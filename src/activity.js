// What other evaluators have been doing, kept live for the signed-in evaluator: the data behind the activity
// feed and the notification bell. Framework-neutral store (like auth.js) read with useSyncExternalStore.
//
//  * Refreshes the moment the database pulse changes (Realtime), plus a cheap check every 20 s.
//  * "Unread" = events by OTHER evaluators newer than the last one you saw (remembered per account in this browser).
//  * A pop-up message appears when a colleague scores while you have the app open.
import { fetchActivity, fetchPulse, onDataChanged, subscribeLive } from './api.js'
import { toast } from './toast.js'

const POLL_MS = 20_000
const EMPTY = { items: [], seenId: 0, ready: false, failed: false, me: null }
let state = EMPTY
const subs = new Set()

export const getActivity = () => state
export function subscribeActivity(fn) {
  subs.add(fn)
  return () => subs.delete(fn)
}
function set(patch) {
  state = { ...state, ...patch }
  subs.forEach((fn) => fn())
}

const seenKey = (uid) => `sa-seen-activity:${uid}`
function readSeen(uid) {
  try {
    const v = localStorage.getItem(seenKey(uid))
    return v === null ? null : Number(v)
  } catch {
    return null
  }
}
function writeSeen(uid, id) {
  try { localStorage.setItem(seenKey(uid), String(id)) } catch { /* storage blocked: unread just resets */ }
}

/* ---------- wording (shared by the feed, the bell and the pop-ups) ---------- */
export const whoOf = (a, me) => (a.supervisorId === me ? 'You' : a.name || 'Another evaluator')
export const verbOf = (a) => (a.action === 'scored' ? 'scored' : a.action === 'updated' ? 'updated the score of' : 'removed the score of')
export const describe = (a, me) => `${whoOf(a, me)} ${verbOf(a)} ${a.subject}`
/** Events by someone else that you have not seen yet. */
export const unreadOf = (s) => s.items.filter((a) => a.id > s.seenId && a.supervisorId !== s.me)

function announce(fresh, me) {
  if (!fresh.length) return
  toast('ok', fresh.length === 1 ? describe(fresh[0], me) : `${fresh.length} new updates from other evaluators.`)
}

/** Everything seen up to now (call when the bell is opened). */
export function markAllSeen() {
  const top = state.items[0]?.id
  if (top === undefined || top <= state.seenId) return
  writeSeen(state.me, top)
  set({ seenId: top })
}

let stopCurrent = () => {}
export function stopActivity() {
  stopCurrent()
  stopCurrent = () => {}
  state = EMPTY
  subs.forEach((fn) => fn())
}

export function startActivity(userId) {
  stopCurrent()
  const stored = readSeen(userId)
  state = { ...EMPTY, me: userId, seenId: stored ?? 0 }
  subs.forEach((fn) => fn())

  let alive = true
  let topId = null // newest event id we have already handled
  let timer
  let last // last pulse value, to skip needless reloads

  const load = async () => {
    try {
      const items = await fetchActivity(60)
      if (!alive) return
      const newTop = items[0]?.id ?? 0
      let seenId = state.seenId
      if (topId === null) {
        // First load in this browser: do not flood a new device with old history as "unread".
        if (stored === null) { seenId = newTop; writeSeen(userId, newTop) }
      } else {
        announce(items.filter((a) => a.id > topId && a.supervisorId !== userId), userId)
      }
      topId = Math.max(topId ?? 0, newTop)
      set({ items, ready: true, failed: false, seenId })
    } catch {
      if (alive) set({ ready: true, failed: true }) // keep what is shown; the next tick retries
    }
  }
  const refresh = () => {
    clearTimeout(timer)
    timer = setTimeout(load, 400) // several pings close together = one reload
  }
  const remember = () => fetchPulse().then((p) => { last = p })
  const tick = async () => {
    if (document.hidden) return
    const p = await fetchPulse()
    if (p === null || p !== last) {
      last = p
      refresh()
    }
  }

  load()
  remember()
  const poll = setInterval(tick, POLL_MS)
  const onVisible = () => !document.hidden && tick()
  document.addEventListener('visibilitychange', onVisible)
  const offLive = subscribeLive(() => { refresh(); remember() })
  const offData = onDataChanged(refresh)

  stopCurrent = () => {
    alive = false
    clearTimeout(timer)
    clearInterval(poll)
    document.removeEventListener('visibilitychange', onVisible)
    offLive()
    offData()
  }
}
