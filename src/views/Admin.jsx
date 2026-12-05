import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, GraduationCap, Lock, Monitor, UserCheck, Users } from 'lucide-react'
import { KIND_LIST, KINDS } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { listEntities, ratingProgress, setEntityActive } from '../api.js'
import { useAuth } from '../hooks.js'
import { toast } from '../toast.js'
import { Avatar, Bar, Card, EmptyState, Notice, PageHeader, Segmented, Select, StatTile, cx } from '../ui.jsx'

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700')}
    >
      <span className={cx('absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
    </button>
  )
}

export default function Admin() {
  const auth = useAuth()
  const isAdmin = auth.profile?.role === 'admin'
  const months = useMemo(() => monthOptions(12), [])
  const [kind, setKind] = useState(KINDS.student)
  const [period, setPeriod] = useState(months[0].value)
  const [lists, setLists] = useState(null) // { student: [...], lab: [...] }
  const [progress, setProgress] = useState(null) // { student: [...], lab: [...] }
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([
        Promise.all(KIND_LIST.map((k) => listEntities(k))),
        Promise.all(KIND_LIST.map((k) => ratingProgress(k, period))),
      ])
      setLists({ student: l[0], lab: l[1] })
      setProgress({ student: p[0], lab: p[1] })
      setError(null)
    } catch (e) {
      setError(e.message)
    }
  }, [period])

  useEffect(() => {
    if (isAdmin) refresh()
  }, [isAdmin, refresh])

  async function toggle(item) {
    try {
      await setEntityActive(kind, item.id, !item.active)
      toast('ok', `${item.name} ${item.active ? 'deactivated' : 'reactivated'}.`)
      await refresh()
    } catch (err) {
      toast('error', err.message)
    }
  }

  if (!isAdmin) {
    return (
      <EmptyState icon={Lock} title="Administrators only">
        Sign in with an administrator account in the <a href="#evaluate" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Evaluate</a> tab.
      </EmptyState>
    )
  }

  const items = lists?.[kind.id]
  const active = (id) => lists?.[id].filter((s) => s.active).length ?? 0

  return (
    <div className="space-y-10">
      <section>
        <PageHeader title="Admin" subtitle="Control who appears on the lists and track scoring progress." />
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          <StatTile icon={Users} label="Active students" value={active('student')} loading={!lists} />
          <StatTile icon={Monitor} label="Active laboratories" value={active('lab')} loading={!lists} />
          <StatTile icon={UserCheck} label="Supervisors" value={progress?.student.length ?? 0} loading={!progress} />
        </div>

        {error && <div className="mb-4"><Notice>{error}</Notice></div>}

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Lists</h2>
            <Segmented
              label="List"
              value={kind.id}
              onChange={(id) => setKind(KINDS[id])}
              options={[
                { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
                { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
              ]}
            />
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inactive {kind.plural} are hidden from scoring and from the leaderboard. Add new ones in the Import tab.
          </p>

          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {!items && [0, 1, 2].map((i) => <li key={i} className="py-3"><div className="skeleton h-11" /></li>)}
            {items?.map((s) => (
              <li key={s.id} className="flex items-center gap-3.5 py-3">
                {kind.id === 'lab' ? (
                  <span aria-hidden="true" className={cx('grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white', !s.active && 'opacity-40 grayscale')}>
                    <Monitor className="size-5" />
                  </span>
                ) : (
                  <Avatar name={s.name} className={cx(!s.active && 'opacity-40 grayscale')} />
                )}
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate font-semibold', !s.active && 'text-slate-400 line-through dark:text-slate-500')}>{s.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{s.active ? 'Active' : 'Inactive · hidden'}</span>
                </span>
                <Switch checked={s.active} onChange={() => toggle(s)} label={`${s.active ? 'Deactivate' : 'Reactivate'} ${s.name}`} />
              </li>
            ))}
            {items?.length === 0 && <li className="py-8 text-center text-sm text-slate-500">Nothing here yet. Use the Import tab to add some.</li>}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="progress-h">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="progress-h" className="text-lg font-bold">Scoring progress</h2>
          <Select label="Month" icon={Calendar} value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full sm:w-52">
            {months.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {!progress && [0, 1].map((i) => <div key={i} className="skeleton h-32" />)}
          {progress?.student.map((p, i) => (
            <Card key={p.id} className="p-4">
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={p.name} size="sm" />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              </div>
              {KIND_LIST.map((k) => {
                const done = k.id === 'student' ? p.done : progress.lab[i]?.done ?? 0
                const of = active(k.id)
                const pct = of ? Math.min(100, Math.round((done / of) * 100)) : 0
                return (
                  <div key={k.id} className="mt-2.5">
                    <div className="mb-1 flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <span>{k.tab}</span>
                      <span className="tabular-nums">{done} / {of}</span>
                    </div>
                    <Bar value={pct} max={100} barClass={pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'} label={`${p.name}, ${k.tab}: ${done} of ${of} scored`} className="h-2.5" />
                  </div>
                )
              })}
            </Card>
          ))}
        </div>
        {progress?.student.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No supervisor accounts yet.</p>}
      </section>
    </div>
  )
}
