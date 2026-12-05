import { CloudOff, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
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

/**
 * Connection and sync status for the signed-in evaluator. Shows nothing while everything is normal.
 * Offline: your scores are being kept on this device. Online with waiting scores: they are being sent.
 */
export default function OfflineBar() {
  const ob = useOutbox()
  if (!ob.uid) return null
  const failed = ob.failed.length
  const n = ob.pending

  let tone, Icon, text, action
  if (ob.offline) {
    tone = 'bg-amber-100 text-amber-950 dark:bg-amber-500/20 dark:text-amber-100'
    Icon = CloudOff
    text = (
      <>
        <strong>You are offline.</strong> Scores you save are kept on this device and sent automatically when the signal returns.
        {n > 0 && <> <strong>{n} waiting to sync.</strong></>}
      </>
    )
    // Weak signal (the browser thinks it is online): let the person try right away instead of waiting for the next automatic try.
    action = n > 0 && !isOffline() && (
      <button type="button" onClick={syncNow} className="shrink-0 rounded-full bg-amber-900 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950">
        Try now
      </button>
    )
  } else if (n > 0) {
    tone = 'bg-sky-100 text-sky-950 dark:bg-sky-500/20 dark:text-sky-100'
    Icon = ob.syncing ? Loader2 : RefreshCw
    text = ob.syncing ? <>Syncing {n} score{n === 1 ? '' : 's'}…</> : <><strong>{n} score{n === 1 ? '' : 's'} waiting to sync.</strong> Trying again automatically.</>
    action = !ob.syncing && (
      <button type="button" onClick={syncNow} className="shrink-0 rounded-full bg-sky-900 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800 dark:bg-sky-200 dark:text-sky-950">
        Sync now
      </button>
    )
  } else if (failed) {
    tone = 'bg-rose-100 text-rose-950 dark:bg-rose-500/20 dark:text-rose-100'
    Icon = TriangleAlert
    text = <><strong>{failed} score{failed === 1 ? '' : 's'} could not be synced.</strong> The server refused {failed === 1 ? 'it' : 'them'}.</>
    action = (
      <span className="flex shrink-0 gap-2">
        <button type="button" onClick={() => review(ob.failed)} className="rounded-full bg-rose-900 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 dark:bg-rose-200 dark:text-rose-950">
          Review
        </button>
        <button type="button" onClick={retryFailed} className="rounded-full px-4 py-2 text-xs font-bold ring-1 ring-inset ring-rose-900/40 hover:bg-rose-200/60 dark:ring-rose-200/40">
          Try again
        </button>
      </span>
    )
  } else {
    return null
  }

  return (
    <div role="status" aria-live="polite" className={cx('sticky top-3 z-30 mb-5 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg', tone)}>
      <Icon className={cx('size-5 shrink-0', ob.syncing && 'animate-spin')} aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-56">{text}</p>
      {action}
    </div>
  )
}
