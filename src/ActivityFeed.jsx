import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Bell, CheckCheck, GraduationCap, History, Monitor } from 'lucide-react'
import { getActivity, markAllSeen, subscribeActivity, unreadOf, verbOf, whoOf } from './activity.js'
import { addDays, dayLabel, isoDay } from './scoring.js'
import { openHistory } from './historyStore.js'
import { Avatar, Card, cx } from './ui.jsx'

export const useActivity = () => useSyncExternalStore(subscribeActivity, getActivity)

const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayOf = (iso) => isoDay(new Date(iso)) // the LOCAL day it happened

function heading(day) {
  const today = isoDay()
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  return dayLabel(day, { weekday: 'long', month: 'short', day: 'numeric' })
}

/** "Today, 9:05 AM" / "Yesterday, 4:10 PM" / "Dec 3, 2026, 8:00 AM" */
function whenText(iso) {
  const d = dayOf(iso)
  const today = isoDay()
  const head = d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : dayLabel(d)
  return `${head}, ${timeOf(iso)}`
}

/** One line of history: who did what to whom, when, and (for late entries) which day it was for. */
export function ActivityRow({ a, me, unread = false, compact = false, when = false }) {
  const Icon = a.kind === 'lab' ? Monitor : GraduationCap
  const forOtherDay = a.day && String(a.day).slice(0, 10) !== dayOf(a.at)
  return (
    <li className={cx('flex items-start gap-3 rounded-xl py-2', unread && 'bg-indigo-50/70 px-2 dark:bg-indigo-500/10', !unread && !compact && 'px-0.5')}>
      <Avatar name={whoOf(a, me)} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className={cx(a.action === 'removed' && 'text-slate-500 dark:text-slate-400')}>
          <strong className="font-semibold">{whoOf(a, me)}</strong> {verbOf(a)}{' '}
          <strong className="font-semibold">{a.subject}</strong>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
          <Icon className="size-3" aria-hidden="true" />
          <time dateTime={a.at}>{when ? whenText(a.at) : timeOf(a.at)}</time>
          {forOtherDay && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium dark:bg-slate-800">for {dayLabel(String(a.day).slice(0, 10), { month: 'short', day: 'numeric' })}</span>}
          {unread && <span className="font-bold text-indigo-600 dark:text-indigo-400">new</span>}
        </p>
      </div>
    </li>
  )
}

function Grouped({ items, me, seenId }) {
  const groups = []
  for (const a of items) {
    const d = dayOf(a.at)
    const g = groups.at(-1)
    if (g && g.day === d) g.items.push(a)
    else groups.push({ day: d, items: [a] })
  }
  return groups.map((g) => (
    <div key={g.day} className="mt-3 first:mt-0">
      <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{heading(g.day)}</h3>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {g.items.map((a) => (
          <ActivityRow key={a.id} a={a} me={me} unread={a.id > seenId && a.supervisorId !== me} />
        ))}
      </ul>
    </div>
  ))
}

/** Card for the dashboard sidebar: the latest activity, grouped by day, with a "show more". */
export function ActivityFeed({ limit = 6, className }) {
  const a = useActivity()
  const [more, setMore] = useState(false)
  const shown = a.items.slice(0, more ? 30 : limit)
  const unread = unreadOf(a).length
  return (
    <Card className={cx('p-4 sm:p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-bold sm:text-base">
          <Bell className="size-4 text-indigo-500" aria-hidden="true" /> Recent activity
          {unread > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{unread}</span>}
        </h2>
        {unread > 0 && (
          <button type="button" onClick={markAllSeen} className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950">
            <CheckCheck className="size-3.5" aria-hidden="true" /> Mark read
          </button>
        )}
      </div>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Who scored whom and when. Points are never shown.</p>

      <div className="mt-3">
        {!a.ready && <div className="skeleton h-24" aria-hidden="true" />}
        {a.ready && a.failed && a.items.length === 0 && <p className="text-sm text-slate-500">Could not load activity. It will retry on its own.</p>}
        {a.ready && !a.failed && a.items.length === 0 && <p className="py-3 text-sm text-slate-500">Nothing yet. Scores you and other evaluators give will appear here.</p>}
        <Grouped items={shown} me={a.me} seenId={a.seenId} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4">
        {a.items.length > limit && (
          <button type="button" onClick={() => setMore((m) => !m)} className="min-h-9 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            {more ? 'Show less' : `Show more (${Math.min(a.items.length, 30) - limit})`}
          </button>
        )}
        <button type="button" onClick={openHistory} className="flex min-h-9 items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          <History className="size-3.5" aria-hidden="true" /> View full history
        </button>
      </div>
    </Card>
  )
}

/** Header bell: a badge with the number of unread updates from OTHER evaluators, and a dropdown list. */
export function NotificationBell() {
  const a = useActivity()
  const [open, setOpen] = useState(false)
  const [seenAtOpen, setSeenAtOpen] = useState(0) // what counted as unread when the list was opened
  const box = useRef(null)
  const unread = unreadOf(a).length

  useEffect(() => {
    if (!open) return
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle() {
    if (!open) {
      setSeenAtOpen(a.seenId) // keep "new" highlights visible while the list is open...
      markAllSeen() // ...but clear the badge
    }
    setOpen((o) => !o)
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-black">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Recent activity" className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] origin-top-right animate-pop rounded-3xl bg-white p-4 text-slate-900 shadow-2xl ring-1 ring-black/10 dark:bg-neutral-900 dark:text-slate-100 dark:ring-white/10">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Recent activity</h2>
            <button type="button" onClick={() => (setOpen(false), openHistory())} className="flex min-h-8 items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              <History className="size-3.5" aria-hidden="true" /> View full history
            </button>
          </div>
          <div className="mt-2 max-h-[60vh] overflow-auto pr-1">
            {a.items.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nothing yet.</p>
            ) : (
              <Grouped items={a.items.slice(0, 10)} me={a.me} seenId={seenAtOpen} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

