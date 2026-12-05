import { useEffect, useState } from 'react'
import { ChevronRight, Monitor } from 'lucide-react'
import Character from './Character.jsx'
import { PASTEL, cx, pastelFor } from './ui.jsx'

/**
 * A big rounded card: a number or label top-left, the name, a cartoon person (or a monitor for
 * laboratories) on the right, and a pastel progress strip along the bottom. Used for the leaderboard
 * and for the evaluator's list of people to score.
 */
export default function PeerCard({
  name, role, topValue, topLabel, art = 'person', pct = 0, stripText, tint, onClick, disabled, hint, index = 0, champion = false, badge = null,
}) {
  const color = tint ?? pastelFor(name).fill
  const [w, setW] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(Math.max(0, Math.min(100, pct))))
    return () => cancelAnimationFrame(id)
  }, [pct])

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{ animationDelay: `${Math.min(index, 9) * 45}ms` }}
      className={cx(
        'group relative flex h-60 w-full animate-fade-up flex-col overflow-hidden rounded-[28px] bg-white text-left shadow-sm ring-1 ring-black/5 transition duration-300 dark:bg-neutral-900 dark:ring-white/10',
        champion && 'animate-aura ring-2 ring-amber-300 dark:ring-amber-400/70',
        disabled ? 'cursor-not-allowed opacity-60' : 'hover:-translate-y-1 hover:shadow-xl hover:shadow-black/10',
      )}
    >
      <div className="relative flex-1 p-5">
        <p className="text-3xl font-black leading-none tracking-tight tabular-nums">{topValue}</p>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{topLabel}</p>
        <div className="absolute bottom-3 left-5 right-[46%]">
          <p className={cx('line-clamp-3 break-words font-extrabold leading-tight tracking-tight', name.length > 24 ? 'text-[14px]' : name.length > 16 ? 'text-[16px]' : 'text-[19px]')}>{name}</p>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{role}</p>
        </div>

        {art === 'lab' ? (
          <span aria-hidden="true" className={cx('absolute -right-2 top-3 grid size-32 place-items-center rounded-full', PASTEL[3].bg)}>
            <Monitor className="size-14 text-sky-500 transition-transform duration-300 group-hover:scale-110" />
          </span>
        ) : (
          <Character name={name} className={cx('absolute -right-1 bottom-0 h-[92%] w-[50%] transition-transform duration-300 group-hover:scale-105', champion && 'animate-float')} />
        )}
      </div>

      {badge}
      <div
        className={cx(
          'relative flex h-14 shrink-0 items-center justify-between overflow-hidden px-5 text-sm font-semibold',
          champion
            ? 'bg-gradient-to-r from-amber-300 via-amber-100 to-amber-300 text-amber-950 dark:from-amber-400 dark:via-amber-200 dark:to-amber-400'
            : 'bg-slate-100/90 dark:bg-white/5',
        )}
      >
        {!champion && (
          <span aria-hidden="true" className={cx('absolute inset-y-0 left-0 transition-[width] duration-700 ease-out', color)} style={{ width: `${w}%` }} />
        )}
        {champion && (
          // Light passing over polished gold: a soft streak that fades out at both edges (no hard edge).
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3 -skew-x-12 animate-sheen bg-gradient-to-r from-transparent via-white/80 to-transparent blur-[2px]" />
        )}
        <span className="relative">{stripText}</span>
        <span className={cx('relative flex items-center gap-1 text-xs', champion ? 'text-amber-900/80' : 'text-slate-600 dark:text-slate-300')}>
          {hint}
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </button>
  )
}
