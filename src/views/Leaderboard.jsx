import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Crown, GraduationCap, Monitor, Search, Trophy, X } from 'lucide-react'
import { KINDS, TOTAL_MAX } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { fetchLeaderboard, onDataChanged } from '../api.js'
import { configured } from '../supabase.js'
import Character from '../Character.jsx'
import PeerCard from '../PeerCard.jsx'
import { Bar, EmptyState, Notice, PASTEL, Pager, Segmented, Select, cx, pastelFor, tone, usePaging } from '../ui.jsx'

const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''))
const MEDAL_STRIP = [
  'bg-amber-200 dark:bg-amber-500/40',
  'bg-slate-300 dark:bg-slate-400/40',
  'bg-orange-200 dark:bg-orange-500/40',
]
const role = (kind) => (kind.id === 'lab' ? 'Laboratory' : 'Student Assistant')

/** Round portrait: the cartoon person for students, a monitor for laboratories. */
function Portrait({ kind, name, className }) {
  const pastel = kind.id === 'lab' ? PASTEL[3] : pastelFor(name)
  return (
    <span aria-hidden="true" className={cx('grid shrink-0 place-items-center overflow-hidden rounded-full', pastel.bg, className)}>
      {kind.id === 'lab' ? <Monitor className="size-1/2 text-sky-500" /> : <Character name={name} crop="head" className="size-full" />}
    </span>
  )
}

/** Full score breakdown for one person or laboratory, in a native <dialog> (Esc and backdrop close it). */
function Detail({ kind, r, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.open && d.close()
  }, [])

  const entries = kind.criteria.map((c) => ({ ...c, v: r.scores[c.key] }))
  // Strongest / weakest are judged by share of each criterion's maximum, so a 20-pointer is not favoured.
  const best = entries.reduce((a, b) => (b.v / b.max > a.v / a.max ? b : a))
  const worst = entries.reduce((a, b) => (b.v / b.max < a.v / a.max ? b : a))
  const t = tone(r.overall)

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="detail-name"
      className="m-auto w-[min(94vw,600px)] overflow-hidden rounded-[32px] bg-[#f7f6f4] p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm dark:bg-neutral-900 dark:text-slate-100"
    >
      <div className="relative p-6 sm:p-8">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20">
          <X className="size-5" />
        </button>

        <div className="flex items-center gap-4">
          <Portrait kind={kind} name={r.name} className="size-20" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Rank {r.rank} · {role(kind)}</p>
            <h2 id="detail-name" className="mt-0.5 text-2xl font-black leading-tight tracking-tight">{r.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Scored by {r.raters} of {r.raterTotal} supervisors</p>
          </div>
        </div>

        <div className="mt-6 rounded-3xl bg-white p-5 dark:bg-white/5">
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">Overall score</p>
            <p className={cx('text-4xl font-black leading-none tabular-nums', t.text)}>
              {fmt(r.overall)}<span className="ml-1 text-base font-bold text-slate-400">/ {TOTAL_MAX}</span>
            </p>
          </div>
          <Bar value={r.overall} max={TOTAL_MAX} barClass={t.bar} label={`Overall ${fmt(r.overall)} out of ${TOTAL_MAX}`} className="mt-3 h-3" />
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">Strongest: {best.short}</span>
          {best.key !== worst.key && (
            <span className="rounded-full bg-amber-100 px-3 py-1.5 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">Room to grow: {worst.short}</span>
          )}
        </div>

        <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {entries.map((c) => (
            <div key={c.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300" title={c.label}>{c.short}</span>
                <span className={cx('font-bold tabular-nums', tone(c.v, c.max).text)}>
                  {fmt(c.v)}<span className="font-medium text-slate-400"> / {c.max}</span>
                </span>
              </div>
              <Bar value={c.v} max={c.max} barClass={tone(c.v, c.max).bar} label={`${c.label}: ${fmt(c.v)} out of ${c.max}`} />
            </div>
          ))}
        </div>
      </div>
    </dialog>
  )
}

/** The right-hand Leaderboard panel: #1 with a crown, then the next ranks. */
function Panel({ kind, rows, loading, onOpen }) {
  const top = rows[0]
  const rest = rows.slice(1, 9)
  return (
    <aside aria-label="Leaderboard" className="rounded-[32px] bg-white/60 p-5 ring-1 ring-black/5 sm:p-6 lg:sticky lg:top-24 dark:bg-white/5 dark:ring-white/10">
      <h2 className="flex items-center gap-2.5 text-3xl font-black tracking-tight">
        Leaderboard
        <span className="grid size-9 place-items-center rounded-full bg-amber-200 text-amber-700 dark:bg-amber-500/30 dark:text-amber-300">
          <Trophy className="size-5" aria-hidden="true" />
        </span>
      </h2>

      {loading && (
        <div className="mt-6 space-y-3" aria-hidden="true">
          <div className="skeleton mx-auto size-24 rounded-full" />
          <div className="skeleton mx-auto h-5 w-40" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-14 rounded-2xl" />)}
        </div>
      )}

      {!loading && !top && <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">Nobody is ranked yet. Scores appear here as soon as supervisors submit them.</p>}

      {top && (
        <button type="button" onClick={() => onOpen(top)} className="mt-6 flex w-full flex-col items-center rounded-3xl p-2 text-center transition hover:bg-white/70 dark:hover:bg-white/5">
          <span className="relative">
            <Crown className="absolute -top-6 left-1/2 size-9 -translate-x-1/2 fill-amber-300 text-amber-500 drop-shadow" aria-hidden="true" />
            <Portrait kind={kind} name={top.name} className="size-24 ring-4 ring-amber-200 dark:ring-amber-500/40" />
            <span className="absolute -bottom-1 left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-amber-300 text-sm font-black text-amber-950 shadow">1</span>
          </span>
          <span className="mt-5 text-xl font-extrabold leading-tight tracking-tight">{top.name}</span>
          <span className="mt-2 rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-neutral-900">
            {fmt(top.overall)} / {TOTAL_MAX} points
          </span>
        </button>
      )}

      <ol className="mt-5 space-y-1.5">
        {rest.map((r, i) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r)}
              className={cx(
                'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition',
                i === 0 ? 'bg-white shadow-md shadow-black/5 dark:bg-white/10' : 'hover:bg-white/70 dark:hover:bg-white/5',
              )}
            >
              <Portrait kind={kind} name={r.name} className="size-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{r.name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(r.overall)} points</span>
              </span>
              <span className={cx('grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold', PASTEL[(r.rank - 1) % PASTEL.length].dot)} aria-label={`Rank ${r.rank}`}>
                {r.rank}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  )
}

export default function Leaderboard() {
  const months = useMemo(() => monthOptions(12), [])
  const [kind, setKind] = useState(KINDS.student)
  const [period, setPeriod] = useState(months[0].value) // '' = all time
  const [state, setState] = useState({ status: 'loading', rows: [], error: '' })
  const [open, setOpen] = useState(null)
  const [q, setQ] = useState('')
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!configured) return setState({ status: 'error', rows: [], error: 'The database is not connected yet (see README).' })
    const mine = ++seq.current
    setState({ status: 'loading', rows: [], error: '' })
    try {
      const rows = await fetchLeaderboard(kind, period)
      if (mine === seq.current) setState({ status: 'ready', rows, error: '' })
    } catch (e) {
      if (mine === seq.current) setState({ status: 'error', rows: [], error: e.message })
    }
  }, [kind, period])

  useEffect(() => {
    setOpen(null)
    setQ('')
    load()
    return onDataChanged(load)
  }, [load])

  const { status, rows, error } = state
  const loading = status === 'loading'
  const shown = useMemo(() => (q.trim() ? rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())) : rows), [rows, q])
  const paging = usePaging(shown, `${kind.id}|${period}|${q}`)
  const label = months.find((m) => m.value === period)?.label ?? 'All time'
  const avg = rows.length ? rows.reduce((s, r) => s + r.overall, 0) / rows.length : 0
  const TitleIcon = kind.id === 'lab' ? Monitor : GraduationCap

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* On phones the leaderboard comes first; on wide screens it sits on the right. */}
      <div className="order-first lg:order-last">
        <Panel kind={kind} rows={rows} loading={loading} onOpen={setOpen} />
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
              {rows.length > 0 && <> · {rows.length} ranked · average {fmt(avg)} / {TOTAL_MAX}</>}
            </p>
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
                      topLabel="Rank"
                      pct={(r.overall / TOTAL_MAX) * 100}
                      tint={MEDAL_STRIP[r.rank - 1]}
                      stripText={`${fmt(r.overall)} / ${TOTAL_MAX}`}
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
