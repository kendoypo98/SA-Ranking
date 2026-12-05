import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronDown, Crown, GraduationCap, Monitor, Search, TrendingUp, Trophy, Users } from 'lucide-react'
import { KINDS, TOTAL_MAX } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { fetchLeaderboard, onDataChanged } from '../api.js'
import { configured } from '../supabase.js'
import { Avatar, Bar, Card, EmptyState, Notice, PageHeader, Segmented, Select, StatTile, cx, inputCls, tone } from '../ui.jsx'

const MEDAL = {
  1: 'from-amber-300 to-amber-500 text-amber-950 shadow-amber-400/40',
  2: 'from-slate-200 to-slate-400 text-slate-800 shadow-slate-400/40',
  3: 'from-orange-300 to-orange-500 text-orange-950 shadow-orange-400/40',
}
const RING = {
  1: 'ring-amber-300/80 dark:ring-amber-500/50',
  2: 'ring-slate-300 dark:ring-slate-600',
  3: 'ring-orange-300/80 dark:ring-orange-500/40',
}
const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''))

function RankBadge({ rank }) {
  return (
    <span
      aria-label={`Rank ${rank}`}
      className={cx(
        'grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold',
        MEDAL[rank]
          ? `bg-gradient-to-br shadow-md ${MEDAL[rank]}`
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      )}
    >
      {rank === 1 ? <Crown className="size-5" aria-hidden="true" /> : rank}
    </span>
  )
}

function Row({ kind, r, open, onToggle, index }) {
  const entries = kind.criteria.map((c) => ({ ...c, v: r.scores[c.key] }))
  // Strongest / weakest are judged by share of each criterion's maximum, so a 20-pointer is not favoured.
  const best = entries.reduce((a, b) => (b.v / b.max > a.v / a.max ? b : a))
  const worst = entries.reduce((a, b) => (b.v / b.max < a.v / a.max ? b : a))
  const t = tone(r.overall)
  return (
    <li
      className={cx(
        'animate-fade-up overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition-shadow duration-200 hover:shadow-md dark:bg-slate-900',
        RING[r.rank] ?? 'ring-slate-200/80 dark:ring-slate-800',
        r.rank <= 3 && 'ring-2',
      )}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3.5 text-left sm:gap-4 sm:p-4">
        <RankBadge rank={r.rank} />
        {kind.id === 'lab' ? (
          <span aria-hidden="true" className="hidden size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white sm:grid">
            <Monitor className="size-5" />
          </span>
        ) : (
          <Avatar name={r.name} className="hidden sm:grid" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold sm:text-base">{r.name}</span>
          <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Users className="size-3.5" aria-hidden="true" />
            Scored by {r.raters} of {r.raterTotal}
          </span>
          <Bar value={r.overall} max={TOTAL_MAX} barClass={t.bar} label={`Overall ${fmt(r.overall)} out of ${TOTAL_MAX}`} className="mt-2 h-1.5 sm:hidden" />
        </span>
        <span className="hidden w-32 sm:block">
          <Bar value={r.overall} max={TOTAL_MAX} barClass={t.bar} label={`Overall ${fmt(r.overall)} out of ${TOTAL_MAX}`} />
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className={cx('text-2xl font-extrabold leading-none tabular-nums', t.text)}>{fmt(r.overall)}</span>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">out of {TOTAL_MAX}</span>
        </span>
        <ChevronDown className={cx('size-5 shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div className="animate-fade-up border-t border-slate-100 px-4 pb-5 pt-4 dark:border-slate-800">
          <div className="mb-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Strongest: {best.short}
            </span>
            {best.key !== worst.key && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                Room to grow: {worst.short}
              </span>
            )}
          </div>
          <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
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
      )}
    </li>
  )
}

function Skeletons() {
  return (
    <ul className="space-y-3" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>
          <Card className="flex items-center gap-4 p-4">
            <div className="skeleton size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-3 w-1/3" />
            </div>
            <div className="skeleton h-8 w-16" />
          </Card>
        </li>
      ))}
    </ul>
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
  const avg = rows.length ? rows.reduce((s, r) => s + r.overall, 0) / rows.length : 0
  const shown = q.trim() ? rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())) : rows
  const label = months.find((m) => m.value === period)?.label ?? 'All time'

  return (
    <div>
      <PageHeader title="Leaderboard" subtitle={`${kind.title} · ${label}`}>
        <Select label="Period" icon={Calendar} value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full sm:w-52">
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
          <option value="">All time</option>
        </Select>
      </PageHeader>

      <Segmented
        label="Leaderboard"
        value={kind.id}
        onChange={(id) => setKind(KINDS[id])}
        className="mb-6 w-full sm:w-auto"
        options={[
          { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
          { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
        ]}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatTile icon={Users} label={`${kind.id === 'lab' ? 'Laboratories' : 'Students'} ranked`} value={rows.length} loading={loading} />
        <StatTile icon={TrendingUp} label="Average score" value={rows.length ? fmt(avg) : '–'} sub={`out of ${TOTAL_MAX}`} loading={loading} />
        <StatTile icon={Trophy} label={kind.id === 'lab' ? 'Best laboratory' : 'Top performer'} value={rows[0]?.name ?? '–'} sub={rows[0] ? `${fmt(rows[0].overall)} points` : undefined} loading={loading} />
      </div>

      {rows.length > 5 && (
        <label className="relative mb-4 block">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${kind.plural}`} className={cx(inputCls, 'pl-10')} />
        </label>
      )}

      {loading && <Skeletons />}
      {status === 'error' && <Notice>{error}</Notice>}
      {status === 'ready' && rows.length === 0 && (
        <EmptyState icon={Trophy} title="No scores for this period yet">
          The ranking appears as soon as supervisors submit their first {kind.id === 'lab' ? 'laboratory' : 'student'} scores for {label}.
        </EmptyState>
      )}
      {status === 'ready' && rows.length > 0 && shown.length === 0 && (
        <p className="py-10 text-center text-sm text-slate-500">Nothing matches “{q}”.</p>
      )}

      {shown.length > 0 && (
        <ol className="space-y-3">
          {shown.map((r, i) => (
            <Row key={r.id} kind={kind} r={r} index={i} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
          ))}
        </ol>
      )}
    </div>
  )
}
