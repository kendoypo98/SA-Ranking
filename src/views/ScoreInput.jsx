import { Check } from 'lucide-react'
import { Card, cx, tone } from '../ui.jsx'

export const isValidScore = (value, max) => value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= max

/**
 * One criterion: type the points (or drag the slider). `value` is a string so half-typed decimals
 * like "12." survive; '' means not scored yet. Scores above the maximum are flagged, like the Excel sheet.
 */
export default function ScoreInput({ id, label, max, value, onChange, last }) {
  const valid = isValidScore(value, max)
  const bad = value !== '' && !valid
  const t = valid ? tone(Number(value), max) : null

  return (
    <Card className={cx('p-4 sm:p-5', bad && 'ring-2 ring-rose-400 dark:ring-rose-500')}>
      <div className="flex items-start justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-bold leading-snug sm:text-base">{label}</label>
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          max {max}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="relative w-28 shrink-0">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            max={max}
            step="any"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={bad}
            aria-describedby={bad ? `${id}-err` : undefined}
            placeholder="0"
            className={cx(
              'min-h-12 w-full rounded-xl border-0 bg-white py-2 pl-3.5 pr-11 text-lg font-bold tabular-nums ring-1 ring-inset transition focus:ring-2 dark:bg-slate-900',
              bad ? 'text-rose-600 ring-rose-400 focus:ring-rose-500' : 'ring-slate-300 focus:ring-indigo-500 dark:ring-slate-700',
            )}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">/ {max}</span>
        </div>

        <input
          type="range"
          aria-label={`${label}: drag to set points`}
          min={0}
          max={max}
          step={0.5}
          value={valid ? Number(value) : 0}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 min-w-0 flex-1 accent-indigo-600"
        />

        <span className={cx('grid size-7 shrink-0 place-items-center rounded-full', valid ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-300 dark:bg-slate-800 dark:text-slate-600')}>
          <Check className="size-4" aria-label={valid ? 'Scored' : 'Not scored yet'} />
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3 text-xs">
        {bad ? (
          <p id={`${id}-err`} role="alert" className="font-semibold text-rose-600 dark:text-rose-400">
            Enter a score from 0 to {max}.
          </p>
        ) : (
          <span className={cx('font-semibold', t ? t.text : 'text-slate-400 dark:text-slate-500')}>
            {valid ? `${Math.round((Number(value) / max) * 100)}% of the maximum` : 'Not scored yet'}
          </span>
        )}
        <button
          type="button"
          onClick={() => onChange(String(max))}
          className="min-h-9 rounded-lg px-2.5 font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950"
        >
          Full marks
        </button>
      </div>
      {last && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Last time ({last.label}):</span>
          <button
            type="button"
            onClick={() => onChange(String(last.value))}
            className="rounded-md bg-slate-100 px-1.5 py-0.5 font-bold tabular-nums text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Use this score again"
          >
            {last.value} / {max}
          </button>
        </p>
      )}
    </Card>
  )
}
