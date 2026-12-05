import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Calendar, GraduationCap, Monitor, Search, Trophy, X } from 'lucide-react'
import { KINDS, TOTAL_MAX } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { monthRange } from '../scoring.js'
import { fetchLeaderboard, fetchPulse, onDataChanged, subscribeLive } from '../api.js'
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
const POLL_MS = 10_000 // safety-net check; the instant updates come from the live channel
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
  // NOTE: do not hook the dialog's own "close" event up to onClose. React's dev double-run closes the dialog
  // in cleanup, which fires that event and would immediately unmount the dialog we just opened.
  // Esc is handled via "cancel"; the X button and backdrop click call onClose directly.

  const entries = kind.criteria.map((c) => ({ ...c, v: r.scores[c.key] }))
  // Strongest / weakest are judged by share of each criterion's maximum, so a 20-pointer is not favoured.
  const best = entries.reduce((a, b) => (b.v / b.max > a.v / a.max ? b : a))
  const worst = entries.reduce((a, b) => (b.v / b.max < a.v / a.max ? b : a))
  const t = tone(r.overall)

  return (
    <dialog
      ref={ref}
      onCancel={(e) => (e.preventDefault(), onClose())}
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
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Scored on {r.days} day{r.days === 1 ? '' : 's'} by {r.raters} of {r.raterTotal} supervisors
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-3xl bg-white p-5 dark:bg-white/5">
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">Overall score <span className="font-normal">(points earned ÷ points possible)</span></p>
            <p className={cx('text-4xl font-black leading-none tabular-nums', t.text)}>
              {fmt(r.overall)}<span className="ml-0.5 text-2xl font-extrabold">%</span>
            </p>
          </div>
          <Bar value={r.overall} max={TOTAL_MAX} barClass={t.bar} label={`Overall ${fmt(r.overall)} percent`} className="mt-3 h-3" />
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

// Pastel bubbles for ranks 2, 3, 4... on the dark panel (always dark, so always the light pastels).
const RANK_DOT = ['bg-violet-200', 'bg-amber-200', 'bg-slate-300', 'bg-emerald-200', 'bg-emerald-200', 'bg-pink-200']
// Floating confetti dots, some clipped by the edges like the reference.
const CONFETTI = [
  'bg-emerald-200 size-14 -left-5 top-28',
  'bg-violet-300 size-10 -right-3 top-12',
  'bg-violet-200 size-6 left-6 top-14',
  'bg-emerald-200 size-3 right-12 top-36',
  'bg-amber-200 size-3 right-7 top-56',
  'bg-white size-2 left-14 top-52',
]

function Crown3D({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.55" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <path d="M5 40 1 12l16 13L32 3l15 22 16-13-4 28z" fill={`url(#${id})`} stroke="#b45309" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="5" y="36" width="54" height="9" rx="3.5" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
      <circle cx="32" cy="9" r="3" fill="#fff" fillOpacity="0.9" />
      <circle cx="1.5" cy="12" r="2.4" fill="#fde68a" />
      <circle cx="62.5" cy="12" r="2.4" fill="#fde68a" />
      <circle cx="20" cy="40.5" r="1.8" fill="#fff" fillOpacity="0.8" />
      <circle cx="32" cy="40.5" r="1.8" fill="#fff" fillOpacity="0.8" />
      <circle cx="44" cy="40.5" r="1.8" fill="#fff" fillOpacity="0.8" />
    </svg>
  )
}

function Medal({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 44 56" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#fef3c7" />
          <stop offset="0.5" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </radialGradient>
      </defs>
      <path d="M11 28 7 54l10-6 6 6 3-26z" fill="#f59e0b" />
      <path d="M33 28l4 26-10-6-6 6-3-26z" fill="#fbbf24" />
      <circle cx="22" cy="19" r="16" fill={`url(#${id})`} stroke="#b45309" strokeWidth="1.2" />
      <circle cx="22" cy="19" r="11.5" fill="none" stroke="#b45309" strokeOpacity="0.35" strokeWidth="1" />
      <text x="22" y="25" textAnchor="middle" fontSize="17" fontWeight="800" fill="#78350f" fontFamily="inherit">1</text>
    </svg>
  )
}

/** Counts a number up (and between values when scores change live). Skips the effect if motion is reduced. */
function useCountUp(target, ms = 1000) {
  const [v, setV] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setV(target)
      return
    }
    const start = performance.now()
    const a = from.current
    let raf
    const step = (t) => {
      const p = Math.min(1, (t - start) / ms)
      const cur = a + (target - a) * (1 - Math.pow(1 - p, 3))
      from.current = cur
      setV(cur)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

const SPARKLES = [
  'left-[-14px] top-3 size-4 text-amber-200',
  'right-[-12px] top-10 size-3.5 text-white',
  'left-[-6px] bottom-6 size-3 text-fuchsia-200',
  'right-[-18px] bottom-1 size-4 text-amber-300',
]

/** Rank 1: crown, medal and avatar all move. Remounted (and so replayed) whenever the leader changes. */
function Champion({ kind, top, onOpen }) {
  const score = useCountUp(top.overall)
  return (
    <button
      type="button"
      onClick={() => onOpen(top)}
      className="group mt-10 flex w-full animate-pop flex-col items-center text-center"
      aria-label={`${top.name}, rank 1. Show details`}
    >
      <span className="relative animate-float">
        <span aria-hidden="true" className="absolute -inset-5 animate-glow rounded-full bg-amber-300/40 blur-2xl" />
        <Crown3D className="absolute -top-9 left-1/2 z-10 h-11 w-16 -translate-x-1/2 animate-crown drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" />
        <span className="relative block rounded-full bg-fuchsia-200 p-2">
          <Portrait kind={kind} name={top.name} className="size-24" />
        </span>
        <Medal className="absolute -bottom-6 left-1/2 z-10 h-14 w-11 origin-top -translate-x-1/2 animate-sway drop-shadow-lg" />
        {SPARKLES.map((c, i) => (
          <svg key={c} viewBox="0 0 24 24" aria-hidden="true" className={cx('absolute animate-twinkle', c)} style={{ animationDelay: `${i * 0.55}s` }}>
            <path d="M12 0 14.5 9.5 24 12 14.5 14.5 12 24 9.5 14.5 0 12 9.5 9.5z" fill="currentColor" />
          </svg>
        ))}
      </span>
      <span className="mt-9 text-2xl font-bold leading-tight tracking-tight">{top.name}</span>
      <span className="relative mt-3 -rotate-2 animate-wiggle overflow-hidden rounded-full bg-emerald-200 px-5 py-2 text-sm font-bold tabular-nums text-emerald-950 shadow-lg shadow-emerald-300/20">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3 -skew-x-12 animate-sheen bg-gradient-to-r from-transparent via-white/90 to-transparent blur-[1px]" />
        <span className="relative">
          {Math.abs(score - top.overall) < 0.05 ? fmt(top.overall) : score.toFixed(1)}%
        </span>
      </span>
    </button>
  )
}

/** The dark Leaderboard panel: #1 wearing a crown and medal, then the next ranks. */
export function Panel({ kind, rows, loading, onOpen }) {
  const top = rows[0]
  const rest = rows.slice(1, 9)
  return (
    <aside aria-label="Leaderboard" className="relative isolate overflow-hidden rounded-[36px] bg-black p-5 pb-6 text-white shadow-2xl shadow-black/20 sm:p-7 lg:sticky lg:top-24">
      {CONFETTI.map((c, i) => (
        <span
          key={c}
          aria-hidden="true"
          className={cx('pointer-events-none absolute -z-10 animate-drift rounded-full', c)}
          style={{ animationDuration: `${5 + i * 0.9}s`, animationDelay: `${-i * 1.4}s` }}
        />
      ))}

      <h2 className="flex items-center justify-center gap-2 text-xl font-bold tracking-tight">
        Leaderboard
        <Trophy className="size-5 fill-amber-300 text-amber-400" aria-hidden="true" />
      </h2>

      {loading && (
        <div className="mt-8 space-y-3" aria-hidden="true">
          <div className="skeleton mx-auto size-28 rounded-full !bg-white/10" />
          <div className="skeleton mx-auto h-6 w-44 !bg-white/10" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-16 rounded-2xl !bg-white/10" />)}
        </div>
      )}

      {!loading && !top && (
        <p className="mt-8 text-center text-sm text-neutral-400">Nobody is ranked yet. Scores appear here as soon as supervisors submit them.</p>
      )}

      {top && <Champion key={top.id} kind={kind} top={top} onOpen={onOpen} />}

      <ol className="mt-8 space-y-2.5">
        {rest.map((r, i) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r)}
              className={cx(
                'flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition',
                i === 0 ? 'bg-white text-neutral-900 shadow-lg' : 'bg-neutral-900 text-white hover:bg-neutral-800',
              )}
            >
              <Portrait kind={kind} name={r.name} className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                <span className={cx('text-xs', i === 0 ? 'text-neutral-500' : 'text-neutral-400')}>{fmt(r.overall)}% · {r.days} day{r.days === 1 ? '' : 's'}</span>
              </span>
              <span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold text-neutral-900', RANK_DOT[i % RANK_DOT.length])} aria-label={`Rank ${r.rank}`}>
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
  const [openId, setOpenId] = useState(null)
  const [pulse, setPulse] = useState({ ok: true, at: null }) // last successful refresh
  // Keep the details dialog pointed at the freshest row, so it updates while it is open.
  const setOpen = (r) => setOpenId(r ? r.id : null)
  const open = state.rows.find((r) => r.id === openId) ?? null
  const [q, setQ] = useState('')
  const seq = useRef(0)

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!configured) return setState({ status: 'error', rows: [], error: 'The database is not connected yet (see README).' })
      const mine = ++seq.current
      if (!silent) setState({ status: 'loading', rows: [], error: '' })
      try {
        const rows = await fetchLeaderboard(kind, monthRange(period))
        if (mine !== seq.current) return
        setState({ status: 'ready', rows, error: '' })
        setPulse({ ok: true, at: new Date() })
      } catch (e) {
        if (mine !== seq.current) return
        if (silent) setPulse((p) => ({ ...p, ok: false })) // keep what is on screen and say we are retrying
        else setState({ status: 'error', rows: [], error: e.message })
      }
    },
    [kind, period],
  )

  // Initial load, then stay live: an instant push from the database, plus a cheap check every 10 s.
  useEffect(() => {
    setOpenId(null)
    setQ('')
    load()
    if (!configured) return

    let timer
    let last
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => load({ silent: true }), 400) // several pings close together = one reload
    }
    const remember = () => fetchPulse().then((p) => { last = p })
    const tick = async () => {
      if (document.hidden) return
      const p = await fetchPulse()
      if (p === null || p !== last) { // null = pulse unavailable: fall back to reloading every tick
        last = p
        refresh()
      }
    }
    remember()
    const poll = setInterval(tick, POLL_MS)
    const onVisible = () => !document.hidden && tick()
    document.addEventListener('visibilitychange', onVisible)
    const offLive = subscribeLive(() => { refresh(); remember() })
    const offData = onDataChanged(refresh)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      offLive()
      offData()
    }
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
              {rows.length > 0 && <> · {rows.length} ranked · average {fmt(avg)}%</>}
            </p>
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
