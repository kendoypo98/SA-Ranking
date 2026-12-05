import { useEffect, useState, useSyncExternalStore } from 'react'
import { AlertCircle, ArrowUpDown, Calendar, CheckCircle2, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
import { dismissToast, getToasts, subscribeToasts } from './toast.js'
import Character, { traits } from './Character.jsx'

export const cx = (...a) => a.filter(Boolean).join(' ')

/* ---------- buttons ---------- */
const VARIANTS = {
  primary:
    'bg-neutral-900 text-white shadow-sm hover:bg-neutral-700 active:bg-black disabled:bg-neutral-900/40 disabled:shadow-none dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:disabled:bg-white/40',
  secondary:
    'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-700 disabled:opacity-50',
  ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 disabled:opacity-50',
}
const SIZES = { sm: 'min-h-9 px-3 text-sm', md: 'min-h-11 px-4 text-[15px]', lg: 'min-h-12 px-6 text-base' }

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }) {
  return (
    <button
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors duration-200 disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

/* ---------- surfaces ---------- */
export function Card({ className, children, ...rest }) {
  return (
    <div
      className={cx(
        'rounded-[26px] bg-white shadow-sm ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function Notice({ kind = 'error', children }) {
  const Icon = kind === 'ok' ? CheckCircle2 : AlertCircle
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm font-medium',
        kind === 'ok'
          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{children}</p>
    </Card>
  )
}

/* ---------- form bits ---------- */
export const inputCls =
  'w-full min-h-11 rounded-2xl border-0 bg-white px-3.5 py-2.5 text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 transition focus:ring-2 focus:ring-indigo-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500'

export function Field({ label, hint, children, className }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  )
}

export function Select({ label, icon: Icon, className, children, ...rest }) {
  return (
    <label className={cx('relative block', className)}>
      <span className="sr-only">{label}</span>
      {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
      <select className={cx(inputCls, 'appearance-none pr-9 font-medium', Icon && 'pl-9')} {...rest}>
        {children}
      </select>
      <svg className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5 7.5l5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  )
}

/** A day picker (native calendar) styled like the other selects. `max` stops people picking future days. */
export function DateField({ label, value, onChange, max, min, className }) {
  return (
    <label className={cx('relative block', className)}>
      <span className="sr-only">{label}</span>
      <Calendar className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className={cx(inputCls, 'pl-9 font-medium')}
      />
    </label>
  )
}

/* ---------- people ---------- */
// Soft pastel pairs used for avatars, progress strips and rank bubbles (same person -> same colour).
export const PASTEL = [
  { bg: 'bg-violet-100 dark:bg-violet-500/25', fill: 'bg-violet-200 dark:bg-violet-500/40', dot: 'bg-violet-200 text-violet-800 dark:bg-violet-500/30 dark:text-violet-200' },
  { bg: 'bg-amber-100 dark:bg-amber-500/25', fill: 'bg-amber-200 dark:bg-amber-500/40', dot: 'bg-amber-200 text-amber-800 dark:bg-amber-500/30 dark:text-amber-200' },
  { bg: 'bg-emerald-100 dark:bg-emerald-500/25', fill: 'bg-emerald-200 dark:bg-emerald-500/40', dot: 'bg-emerald-200 text-emerald-800 dark:bg-emerald-500/30 dark:text-emerald-200' },
  { bg: 'bg-sky-100 dark:bg-sky-500/25', fill: 'bg-sky-200 dark:bg-sky-500/40', dot: 'bg-sky-200 text-sky-800 dark:bg-sky-500/30 dark:text-sky-200' },
  { bg: 'bg-pink-100 dark:bg-pink-500/25', fill: 'bg-pink-200 dark:bg-pink-500/40', dot: 'bg-pink-200 text-pink-800 dark:bg-pink-500/30 dark:text-pink-200' },
  { bg: 'bg-orange-100 dark:bg-orange-500/25', fill: 'bg-orange-200 dark:bg-orange-500/40', dot: 'bg-orange-200 text-orange-800 dark:bg-orange-500/30 dark:text-orange-200' },
]
export const pastelFor = (name) => PASTEL[traits(name).tint]

export function Avatar({ name, size = 'md', className }) {
  const dim = size === 'lg' ? 'size-14' : size === 'sm' ? 'size-8' : 'size-11'
  return (
    <span aria-hidden="true" className={cx('grid shrink-0 place-items-center overflow-hidden rounded-full', pastelFor(name).bg, dim, className)}>
      <Character name={name} crop="head" className="size-full" />
    </span>
  )
}

/* ---------- data viz ---------- */
/** Colour for a score, judged by the share of its maximum (so a 15/20 and a 7.5/10 look alike). */
export const tone = (value, max = 100) => {
  const f = value / max
  return f >= 0.9 ? { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' }
    : f >= 0.75 ? { bar: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400' }
    : f >= 0.6 ? { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' }
    : { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' }
}

/** Pill-style switch between a few options (value/label/icon). */
export function Segmented({ label, value, onChange, options, className }) {
  return (
    <div role="group" aria-label={label} className={cx('inline-flex rounded-full bg-black/5 p-1 dark:bg-white/10', className)}>
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cx(
            'flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-200 sm:px-4',
            value === v ? 'bg-neutral-900 text-white shadow-sm dark:bg-white dark:text-neutral-900' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
          )}
        >
          {Icon && <Icon className="size-4" aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  )
}

/** Horizontal bar that animates from 0 to its value on mount. */
export function Bar({ value, max = 5, barClass = 'bg-indigo-500', label, className }) {
  const [w, setW] = useState(0)
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(pct))
    return () => cancelAnimationFrame(id)
  }, [pct])
  return (
    <span
      role="img"
      aria-label={label}
      className={cx('block h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800', className)}
    >
      <span className={cx('block h-full rounded-full transition-[width] duration-700 ease-out', barClass)} style={{ width: `${w}%` }} />
    </span>
  )
}

export function StatTile({ icon: Icon, label, value, sub, loading }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        {loading ? (
          <div className="skeleton mt-1.5 h-6 w-24" />
        ) : (
          <p className="truncate text-xl font-extrabold leading-tight">{value}</p>
        )}
        {sub && !loading && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
      </div>
    </Card>
  )
}

/* ---------- toasts ---------- */
export function Toaster() {
  const items = useSyncExternalStore(subscribeToasts, getToasts)
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 mx-auto flex w-full max-w-md flex-col gap-2 px-4 sm:top-20"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={cx(
            'pointer-events-auto flex animate-pop items-start gap-3 rounded-xl p-3.5 text-sm font-medium shadow-lg ring-1',
            t.kind === 'error'
              ? 'bg-rose-50 text-rose-900 ring-rose-200 dark:bg-rose-950 dark:text-rose-100 dark:ring-rose-900'
              : 'bg-white text-slate-900 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700',
          )}
        >
          {t.kind === 'error' ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-500" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden="true" />
          )}
          <span className="flex-1">{t.text}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="-m-1 rounded p-1 opacity-60 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

/* ---------- sorting + paging ---------- */
export const PAGE_SIZES = [12, 24, 48] // multiples of 3 and 2, so card grids fill their last row

/** Slices `items` into pages. `resetKey` changes (search, filter, sort...) send you back to page 1. */
export function usePaging(items, resetKey, initialSize = PAGE_SIZES[0]) {
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(initialSize)
  useEffect(() => setPage(1), [resetKey, size])
  const pageCount = Math.max(1, Math.ceil(items.length / size))
  const safe = Math.min(page, pageCount)
  const start = (safe - 1) * size
  return { page: safe, setPage, size, setSize, pageCount, start, pageItems: items.slice(start, start + size) }
}

export function SortSelect({ value, onChange, options, className }) {
  return (
    <Select label="Sort by" icon={ArrowUpDown} value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>{text}</option>
      ))}
    </Select>
  )
}

export function Pager({ paging, total, scroll = true }) {
  const { page, pageCount, size, setSize, setPage, start } = paging
  if (total <= PAGE_SIZES[0]) return null
  const go = (n) => {
    setPage(n)
    if (scroll) document.getElementById('main')?.scrollIntoView({ block: 'start' })
  }
  const btn = 'inline-flex size-10 items-center justify-center rounded-xl ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:ring-slate-700 dark:hover:bg-slate-800'
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Showing <strong className="tabular-nums">{start + 1}–{Math.min(start + size, total)}</strong> of <strong className="tabular-nums">{total}</strong>
      </p>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          Per page
          <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="min-h-10 rounded-xl border-0 bg-white px-2 ring-1 ring-inset ring-slate-300 dark:bg-slate-900 dark:ring-slate-700">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-20 text-center text-sm font-semibold tabular-nums" aria-live="polite">Page {page} of {pageCount}</span>
        <button type="button" className={btn} onClick={() => go(page + 1)} disabled={page >= pageCount} aria-label="Next page">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  )
}

/** On/off switch (role="switch"). */
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cx(
        'relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:cursor-wait disabled:opacity-60',
        checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700',
      )}
    >
      <span className={cx('absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
    </button>
  )
}
