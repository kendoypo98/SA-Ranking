import { useEffect, useMemo, useState } from 'react'
import { Calendar, GraduationCap, Monitor, Search, Trophy } from 'lucide-react'
import { KINDS, TOTAL_MAX } from '../criteria.js'
import { monthOptions } from '../periods.js'
import PeerCard from '../PeerCard.jsx'
import { Crown3D, Detail, MEDAL_STRIP, Panel, fmt, role, useLeaderboard } from '../leaderboardParts.jsx'
import { EmptyState, Notice, Pager, Segmented, Select, cx, usePaging } from '../ui.jsx'
import { useTerm } from '../term.js'

export default function Leaderboard() {
  const months = useMemo(() => monthOptions(12), [])
  const [kind, setKind] = useState(KINDS.student)
  const [period, setPeriod] = useState(months[0].value) // '' = all time
  const { status, rows, error, pulse } = useLeaderboard(kind, period)
  const term = useTerm()
  const [openId, setOpenId] = useState(null)
  // Keep the details dialog pointed at the freshest row, so it updates while it is open.
  const setOpen = (r) => setOpenId(r ? r.id : null)
  const open = rows.find((r) => r.id === openId) ?? null
  const [q, setQ] = useState('')
  useEffect(() => {
    setOpenId(null)
    setQ('')
  }, [kind, period])

  const loading = status === 'loading'
  const shown = useMemo(() => (q.trim() ? rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())) : rows), [rows, q])
  const paging = usePaging(shown, `${kind.id}|${period}|${q}`)
  const label = months.find((m) => m.value === period)?.label ?? 'All time'
  const avg = rows.length ? rows.reduce((s, r) => s + r.overall, 0) / rows.length : 0
  const TitleIcon = kind.id === 'lab' ? Monitor : GraduationCap

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* On phones the leaderboard comes first; on wide screens it sits on the right. */}
      <div className="order-first lg:order-last">
        <Panel kind={kind} rows={rows} loading={loading} onOpen={setOpen} className="lg:sticky lg:top-24" />
      </div>

      <section aria-label={kind.tab} className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight sm:text-4xl">
              {kind.tab}
              <span className="grid size-10 place-items-center rounded-full bg-violet-200 text-violet-700 dark:bg-violet-500/30 dark:text-violet-200">
                <TitleIcon className="size-5" aria-hidden="true" />
              </span>
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {kind.title} · {label}
              {rows.length > 0 && <> · {rows.length} ranked · average {fmt(avg)}%</>}
            </p>
            {term.ready && term.supported && (
              <p className="mt-1 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                {term.term ? term.term.name : 'No semester is running right now. The ranking starts again when the next one begins.'}
              </p>
            )}
            {pulse.at && (
              <p className="mt-1 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400" role="status">
                <span aria-hidden="true" className={cx('size-2 rounded-full', pulse.ok ? 'animate-pulse bg-emerald-500' : 'bg-amber-500')} />
                {pulse.ok ? 'Live' : 'Reconnecting…'} · updated {pulse.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
              </p>
            )}
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search"
              className="min-h-12 w-full rounded-full border-0 bg-black/[0.06] pl-11 pr-4 text-[15px] placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-neutral-900 dark:bg-white/10 dark:focus:bg-white/15 dark:focus:ring-white"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Segmented
            label="Leaderboard"
            value={kind.id}
            onChange={(id) => setKind(KINDS[id])}
            className="w-full sm:w-auto"
            options={[
              { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
              { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
            ]}
          />
          <Select label="Period" icon={Calendar} value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full sm:ml-auto sm:w-52">
            {months.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
            <option value="">All time</option>
          </Select>
        </div>

        <div className="mt-6">
          {status === 'error' && <Notice>{error}</Notice>}
          {loading && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-60 rounded-[28px]" />)}
            </div>
          )}
          {status === 'ready' && rows.length === 0 && (
            <EmptyState icon={Trophy} title="No scores for this period yet">
              The ranking appears as soon as supervisors submit their first {kind.id === 'lab' ? 'laboratory' : 'student'} scores for {label}.
            </EmptyState>
          )}
          {status === 'ready' && rows.length > 0 && shown.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nothing matches “{q}”.</p>}

          {shown.length > 0 && (
            <>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {paging.pageItems.map((r, i) => (
                  <li key={r.id}>
                    <PeerCard
                      index={i}
                      name={r.name}
                      role={role(kind)}
                      art={kind.id === 'lab' ? 'lab' : 'person'}
                      topValue={String(r.rank).padStart(2, '0')}
                      topLabel={`Rank · ${r.days} day${r.days === 1 ? '' : 's'} scored`}
                      pct={(r.overall / TOTAL_MAX) * 100}
                      tint={MEDAL_STRIP[r.rank - 1]}
                      champion={r.rank === 1}
                      badge={r.rank === 1 ? <Crown3D className="absolute right-[calc(25%-1.35rem)] top-3 z-10 h-8 w-11 rotate-3 animate-crown drop-shadow" /> : null}
                      stripText={`${fmt(r.overall)}%`}
                      hint="Details"
                      onClick={() => setOpen(r)}
                    />
                  </li>
                ))}
              </ul>
              <Pager paging={paging} total={shown.length} />
            </>
          )}
        </div>
      </section>

      {open && <Detail kind={kind} r={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
