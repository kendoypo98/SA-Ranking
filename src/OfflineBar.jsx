import { useEffect, useRef, useState } from 'react'
import { CloudOff, Loader2, RefreshCw, TriangleAlert, Wifi } from 'lucide-react'
import { isOffline } from './api.js'
import { discardFailed, retryFailed, syncNow, useOutbox } from './offline.js'
import { swal } from './swal.js'
import { cx } from './ui.jsx'

const dayText = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Lets the person see the scores the server refused, and decide: try again, or discard them. */
async function review(failed) {
  const res = await swal.fire({
    icon: 'warning',
    title: `${failed.length} score${failed.length === 1 ? '' : 's'} could not be synced`,
    text: 'The server refused these (for example, a day that is too old to add a new score for). Your other scores are fine.',
    confirmText: 'Discard them',
    cancelText: 'Keep for now',
    focus: 'cancel',
    content: (
      <ul className="mx-auto mt-4 max-h-48 max-w-sm space-y-2 overflow-y-auto text-left text-sm">
        {failed.map((f) => (
          <li key={f.id} className="rounded-2xl bg-slate-100 px-3.5 py-2.5 dark:bg-white/10">
            <span className="font-semibold">{f.name || 'Unknown'}</span> · {dayText(f.day)} · {f.op === 'remove' ? 'removal' : 'score'}
            <span className="mt-0.5 block text-xs text-rose-700 dark:text-rose-300">{f.reason}</span>
          </li>
        ))}
      </ul>
    ),
  })
  if (res.confirmed) discardFailed()
}

const btn = 'shrink-0 rounded-full px-4 py-2.5 text-[13px] font-bold transition duration-150 hover:-translate-y-0.5 active:translate-y-0'

/**
 * Connection and sync status for the signed-in evaluator. Shows nothing while everything is normal.
 * Offline: your scores are being kept on this device. Online with waiting scores: they are being sent.
 * It sticks just under the black header (never over it) and uses solid colours so the text is always readable.
 */
export default function OfflineBar() {
  const ob = useOutbox()
  const wasOffline = useRef(false)
  const [flash, setFlash] = useState(false) // a short green "back online" moment when the signal returns
  const failed = ob.failed.length
  const n = ob.pending

  useEffect(() => {
    if (ob.offline) {
      wasOffline.current = true
      return
    }
    if (!wasOffline.current) return
    wasOffline.current = false
    setFlash(true)
    const t = setTimeout(() => setFlash(false), 2600)
    return () => clearTimeout(t)
  }, [ob.offline])

  if (!ob.uid) return null

  let state, tone, Icon, title, text, action
  const weak = ob.offline && !isOffline() // the browser says online, but requests are failing
  if (ob.offline) {
    state = 'offline'
    tone = 'bg-amber-100 text-amber-950 ring-amber-500/30 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-400/30'
    Icon = CloudOff
    title = 'You are offline'
    text = 'Scores you save are kept on this device and sent automatically when the signal returns.'
    action = weak && n > 0 && (
      <button type="button" onClick={syncNow} className={cx(btn, 'bg-amber-900 text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950')}>Try now</button>
    )
  } else if (n > 0) {
    state = ob.syncing ? 'syncing' : 'waiting'
    tone = 'bg-sky-100 text-sky-950 ring-sky-500/30 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-400/30'
    Icon = ob.syncing ? Loader2 : RefreshCw
    title = ob.syncing ? 'Syncing your scores…' : 'Scores waiting to sync'
    text = ob.syncing ? 'Sending what you saved while offline.' : 'Trying again automatically.'
    action = !ob.syncing && <button type="button" onClick={syncNow} className={cx(btn, 'bg-sky-900 text-white hover:bg-sky-800 dark:bg-sky-200 dark:text-sky-950')}>Sync now</button>
  } else if (failed) {
    state = 'failed'
    tone = 'bg-rose-100 text-rose-950 ring-rose-500/30 dark:bg-rose-950 dark:text-rose-100 dark:ring-rose-400/30'
    Icon = TriangleAlert
    title = `${failed} score${failed === 1 ? '' : 's'} could not be synced`
    text = `The server refused ${failed === 1 ? 'it' : 'them'}. Review to see why.`
    action = (
      <span className="flex shrink-0 gap-2">
        <button type="button" onClick={() => review(ob.failed)} className={cx(btn, 'bg-rose-900 text-white hover:bg-rose-800 dark:bg-rose-200 dark:text-rose-950')}>Review</button>
        <button type="button" onClick={retryFailed} className={cx(btn, 'ring-1 ring-inset ring-current/40 hover:bg-black/5 dark:hover:bg-white/10')}>Try again</button>
      </span>
    )
  } else if (flash) {
    state = 'online'
    tone = 'bg-emerald-100 text-emerald-950 ring-emerald-500/30 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-400/30'
    Icon = Wifi
    title = 'Back online'
    text = 'Everything is up to date.'
  } else {
    return null
  }

  return (
    // The wrapper sticks right under the black header and has the page colour, so scrolling content never shows through the gap.
    <div className="sticky top-[72px] z-20 -mx-4 mb-3 bg-[#f3f2f0] px-4 pb-2 pt-1 sm:-mx-8 sm:px-8 dark:bg-[#121214]">
    <div
      key={state} // a new state replays the slide-in
      role="status"
      aria-live="polite"
      className={cx('offline-bar overflow-hidden rounded-2xl text-left shadow-lg ring-1', tone)}
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5">
        <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-black/10 dark:bg-white/10">
          {(state === 'offline' || state === 'failed') && <span className="offline-ring absolute inset-0 rounded-full ring-2 ring-current" aria-hidden="true" />}
          <Icon className={cx('relative size-5', state === 'syncing' && 'animate-spin', state === 'offline' && 'offline-icon', state === 'online' && 'offline-icon')} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-44">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-extrabold leading-tight">
            {title}
            {n > 0 && state !== 'syncing' && (
              <span key={n} className="animate-pop rounded-full bg-black/10 px-2 py-0.5 text-xs font-bold tabular-nums dark:bg-white/15">{n} waiting</span>
            )}
          </p>
          <p className="mt-1 text-[13px] leading-snug opacity-85">{text}</p>
        </div>
        {action}
      </div>
      {state === 'syncing' && (
        <div className="h-1 bg-black/10 dark:bg-white/10" aria-hidden="true">
          <div className="offline-run h-full w-2/5 rounded-full bg-current" />
        </div>
      )}
    </div>
    </div>
  )
}
