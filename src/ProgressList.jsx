import { useEffect, useState } from 'react'
import { ListChecks } from 'lucide-react'
import { KIND_LIST } from './criteria.js'
import { listEntities, ratingProgress } from './api.js'
import { dayLabel } from './scoring.js'
import { useActivity } from './ActivityFeed.jsx'
import { Avatar, Bar, Card, cx } from './ui.jsx'

/**
 * How many students and laboratories each evaluator has scored on a day. Counts only, never the scores.
 * Refreshes by itself when anyone scores (it follows the activity feed).
 */
export default function ProgressList({ day, className }) {
  const activity = useActivity()
  const [rows, setRows] = useState(null)
  const [totals, setTotals] = useState({ student: 0, lab: 0 })
  const head = activity.items[0]?.id // changes whenever someone scores, so the bars follow along

  useEffect(() => {
    let cancelled = false
    // allSettled: if one request fails (say the laboratories list) still show everything that did load
    Promise.allSettled([ratingProgress(day), ...KIND_LIST.map((k) => listEntities(k, { activeOnly: true }))]).then(([p, students, labs]) => {
      if (cancelled) return
      setRows((prev) => (p.status === 'fulfilled' ? p.value : (prev ?? [])))
      setTotals({ student: students.value?.length ?? 0, lab: labs.value?.length ?? 0 })
    })
    return () => {
      cancelled = true
    }
  }, [day, head])

  return (
    <Card className={cx('p-4 sm:p-5', className)}>
      <h2 className="flex items-center gap-2 text-[15px] font-bold sm:text-base">
        <ListChecks className="size-4 text-indigo-500" aria-hidden="true" /> Scoring progress
      </h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{dayLabel(day)} · how many each evaluator scored</p>

      <ul className="mt-3 space-y-4">
        {rows === null && [0, 1].map((i) => <li key={i}><div className="skeleton h-16" aria-hidden="true" /></li>)}
        {rows?.map((p) => (
          <li key={p.id}>
            <div className="mb-2 flex items-center gap-2.5">
              <Avatar name={p.name} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {p.name}
                {p.id === activity.me && <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">you</span>}
              </span>
            </div>
            {KIND_LIST.map((k) => {
              const done = p[k.id]
              const of = totals[k.id]
              const pct = of ? Math.min(100, Math.round((done / of) * 100)) : 0
              return (
                <div key={k.id} className="mt-1.5">
                  <div className="mb-0.5 flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <span>{k.tab}</span>
                    <span className="tabular-nums">{done} / {of}</span>
                  </div>
                  <Bar value={pct} max={100} barClass={pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'} label={`${p.name}, ${k.tab}: ${done} of ${of} scored`} className="h-2" />
                </div>
              )
            })}
          </li>
        ))}
        {rows?.length === 0 && <li className="py-2 text-sm text-slate-500">No evaluator accounts yet.</li>}
      </ul>
    </Card>
  )
}
