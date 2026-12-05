// Offline support for the evaluator page.
//
//  * SAVE QUEUE ("outbox"): when a score cannot reach the server (no signal, timeout) it is kept on this device, in
//    localStorage under the evaluator's own id, and the person is told. When the connection is back it is sent
//    automatically, one item at a time, and a SWAL confirms what was synced. Sending is safe to repeat (saving a
//    score updates the day's row, removing deletes it), so a request that half-succeeded just happens again.
//  * READ CACHE: the lists the scoring screen needs (names, my scores) are remembered after each successful load, so
//    the screen still opens when the signal drops. The cache is wiped on sign-out; the outbox is NOT (unsent scores
//    must never be lost), and only ever sends for the account that wrote it.
//
// Nothing here is a second source of truth: the database still checks every score (row level security).
import { createElement as h, useSyncExternalStore } from 'react'
import { KINDS, TOTAL_MAX, totalOf } from './criteria.js'
import { getAuth, signOut, subscribeAuth } from './auth.js'
import { NetworkError, buildEvaluationValues, isOffline, removeEvaluation, saveEvaluation } from './api.js'
import { supabase } from './supabase.js'
import { swal } from './swal.js'
import { toast } from './toast.js'

const OUTBOX = (uid) => `sa-outbox:${uid}`
const CACHE = 'sa-cache:'
const TIMEOUT_MS = 15_000
const RETRY_MS = 15_000
const LOAD_PATIENCE_MS = 6_000

/* ---------- storage ---------- */
const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false } // blocked or full
}

/* ---------- state (a tiny external store, like auth.js) ---------- */
let uid = null
let items = [] // waiting to be sent
let failed = [] // the server refused them (for example: too old to add); the person decides what to do
let syncing = false
let unreachable = false // a request just failed even though the browser says it is online (weak signal)
let snapshot = build()
const subs = new Set()

function build() {
  return { uid, items, failed, syncing, offline: isOffline() || unreachable, pending: items.length }
}
function emit() {
  snapshot = build()
  subs.forEach((fn) => fn())
}
/** Saves the outbox to this device. Returns false only when there was something to keep and it could not be kept. */
function persist() {
  if (!uid) return false
  if (!items.length && !failed.length) {
    try { localStorage.removeItem(OUTBOX(uid)) } catch { /* ignore */ }
    return true
  }
  return write(OUTBOX(uid), { items, failed })
}
function loadFor(id) {
  uid = id
  const saved = id ? read(OUTBOX(id)) : null
  items = Array.isArray(saved?.items) ? saved.items : []
  failed = Array.isArray(saved?.failed) ? saved.failed : []
  emit()
}
export const getOutbox = () => snapshot
export const useOutbox = () => useSyncExternalStore((fn) => (subs.add(fn), () => subs.delete(fn)), getOutbox)

const keyOf = (kindId, entityId, day) => `${kindId}|${entityId}|${day}`
const itemKey = (it) => keyOf(it.kind, it.entityId, it.day)

/** True while this person/day has a score waiting to be sent (to show a "waiting to sync" label). */
export const isQueued = (ob, kindId, entityId, day) => ob.items.some((it) => it.op === 'save' && itemKey(it) === keyOf(kindId, entityId, day))

/* ---------- queueing ---------- */
function enqueue(item) {
  const next = { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, queuedAt: new Date().toISOString() }
  // Only the latest word on the same person and day matters.
  snoozed = false
  items = [...items.filter((it) => itemKey(it) !== itemKey(next)), next]
  failed = failed.filter((it) => itemKey(it) !== itemKey(next))
  if (!persist()) throw new Error('This device has no space left to keep the score. Connect to the internet to save it.')
  emit()
  return next
}
const dropQueued = (kindId, entityId, day) => {
  const k = keyOf(kindId, entityId, day)
  if (!items.some((it) => itemKey(it) === k)) return
  items = items.filter((it) => itemKey(it) !== k)
  persist()
  emit()
}
const withTimeout = (promise, ms = TIMEOUT_MS) =>
  Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new NetworkError('The connection is too slow.')), ms))])
const markReachable = () => {
  if (unreachable) {
    unreachable = false
    emit()
  }
}
const markUnreachable = () => {
  if (!unreachable) {
    unreachable = true
    emit()
  }
}

/**
 * Saves a score. Online: straight to the server. No signal: kept on this device.
 * Returns { queued, row }. Validation errors (a bad score) are thrown either way, so nothing invalid is ever queued.
 */
export async function saveOrQueue({ kind, entity, day, scores, comment }) {
  const values = buildEvaluationValues(kind, scores, comment) // throws on a bad score
  const args = { kind, entityId: entity.id, day, scores, comment }
  if (!isOffline()) {
    try {
      const row = await withTimeout(saveEvaluation(args))
      markReachable()
      dropQueued(kind.id, entity.id, day) // an older waiting copy must not overwrite this newer save later
      return { queued: false, row }
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e
      markUnreachable()
    }
  }
  if (!uid) throw new Error('You are not signed in.')
  enqueue({ op: 'save', kind: kind.id, entityId: entity.id, name: entity.name, day, scores: { ...scores }, comment: comment ?? '' })
  return { queued: true, row: { [kind.fk]: entity.id, supervisor_id: uid, score_date: day, ...values } }
}

/** Removes a score. No signal: the removal waits on this device and happens when the connection returns. */
export async function removeOrQueue({ kind, entity, day }) {
  if (!isOffline()) {
    try {
      await withTimeout(removeEvaluation({ kind, entityId: entity.id, day }))
      markReachable()
      dropQueued(kind.id, entity.id, day)
      return { queued: false }
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e
      markUnreachable()
    }
  }
  if (!uid) throw new Error('You are not signed in.')
  enqueue({ op: 'remove', kind: kind.id, entityId: entity.id, name: entity.name, day })
  return { queued: true }
}

/* ---------- showing waiting scores on top of what the server last said ---------- */
/** `mine` (this day's scores by id) with the waiting saves added and the waiting removals taken out. */
export function overlayMine(kind, day, mine) {
  const out = { ...mine }
  for (const it of items) {
    if (it.kind !== kind.id || it.day !== day) continue
    if (it.op === 'remove') delete out[it.entityId]
    else out[it.entityId] = { [kind.fk]: it.entityId, score_date: day, comment: it.comment || null, ...numeric(kind, it.scores) }
  }
  return out
}
/** `history` (earlier scores by id, newest first) with the waiting saves and removals applied. */
export function overlayHistory(kind, history) {
  const out = { ...history }
  for (const it of items) {
    if (it.kind !== kind.id) continue
    const rest = (out[it.entityId] ?? []).filter((e) => e.date !== it.day)
    if (it.op === 'save') rest.push({ [kind.fk]: it.entityId, score_date: it.day, date: it.day, comment: it.comment || null, ...numeric(kind, it.scores) })
    out[it.entityId] = rest.sort((a, b) => (a.date < b.date ? 1 : -1))
  }
  return out
}
const numeric = (kind, scores) => Object.fromEntries(kind.criteria.map((c) => [c.key, Number(scores[c.key])]))

/* ---------- read cache ---------- */
/** Runs `load`; remembers the result; when the server cannot be reached, answers with the last remembered result. */
export async function cachedLoad(name, load) {
  const key = `${CACHE}${getAuth().session?.user.id ?? 'anon'}:${name}`
  const saved = read(key)
  if (saved !== null && isOffline()) return saved // no signal: do not wait for a request that cannot succeed
  try {
    // With a remembered copy, a slow weak signal gives up after a few seconds instead of leaving the screen loading.
    const value = await (saved !== null ? withTimeout(load(), LOAD_PATIENCE_MS) : load())
    write(key, value)
    markReachable()
    return value
  } catch (e) {
    if (e instanceof NetworkError) {
      markUnreachable()
      if (saved !== null) return saved
    }
    throw e
  }
}
function clearCache() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE)) localStorage.removeItem(k)
  } catch { /* ignore */ }
}

/* ---------- sending ---------- */
const run = (it) => {
  const kind = KINDS[it.kind]
  if (!kind) throw new Error('This item belongs to a list that no longer exists.')
  return it.op === 'remove'
    ? removeEvaluation({ kind, entityId: it.entityId, day: it.day })
    : saveEvaluation({ kind, entityId: it.entityId, day: it.day, scores: it.scores, comment: it.comment ?? '' })
}
const label = (it) => `${it.name || 'Unknown'} (${new Date(`${it.day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`
const listNames = (list) => {
  const names = list.map(label)
  return names.length <= 4 ? names.join(', ') : `${names.slice(0, 4).join(', ')} and ${names.length - 4} more`
}

/** Sends everything waiting. Returns { sent, refused }. Throws if nothing could be sent because there is still no connection. */
async function runSync() {
  syncing = true
  emit()
  const sent = []
  const refused = []
  let stopped = false
  try {
    for (const it of [...items]) {
      try {
        await withTimeout(run(it))
        items = items.filter((x) => x.id !== it.id)
        sent.push(it)
        markReachable()
      } catch (e) {
        if (e instanceof NetworkError) {
          markUnreachable()
          stopped = true
          break // still no signal: keep everything that is left, try again later
        }
        items = items.filter((x) => x.id !== it.id)
        failed = [...failed, { ...it, reason: e.message || 'The server refused it.' }]
        refused.push(it)
      }
      persist()
    }
  } finally {
    syncing = false
    persist()
    emit()
  }
  if (stopped && !sent.length && !refused.length) throw new Error('Still no connection. Your scores are safe on this device; try again in a moment.')
  return { sent, refused, stopped }
}

const outOf = (it) => {
  const kind = KINDS[it.kind]
  return kind && it.op === 'save' ? `${Math.round(totalOf(kind, it.scores) * 100) / 100} / ${TOTAL_MAX}` : 'Remove score'
}
const dayShort = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

let asking = false // a "send your scores?" pop-up is open
let snoozed = false // the person said "Not yet": do not ask again by itself until something changes (back online again, a new score, or they press Sync now)

/**
 * Asks the evaluator to approve the waiting changes, THEN sends them (a spinner shows in the pop-up; a failure stays in the
 * pop-up so they can try again) and confirms the result. `auto` = triggered by the connection returning, not by a button.
 */
async function requestSync(auto) {
  if (asking || syncing || !uid || !items.length || isOffline()) return
  if (getAuth().session?.user.id !== uid) return // never send one person's scores under another login
  if (auto) {
    if (snoozed) return
    if (unreachable) {
      await probe()
      if (unreachable) return
    }
  }
  asking = true
  snoozed = false
  const list = [...items]
  const res = await swal.fire({
    icon: 'question',
    title: `Back online. Send your ${list.length === 1 ? 'saved score' : `${list.length} saved scores`}?`,
    text: 'You made these while you had no signal. They are only on this device until you confirm. Check them, then send.',
    confirmText: 'Yes, send them',
    cancelText: 'Not yet',
    content: h(
      'ul',
      { className: 'mx-auto mt-4 max-h-52 max-w-sm space-y-2 overflow-y-auto text-left text-sm' },
      list.map((it) =>
        h(
          'li',
          { key: it.id, className: 'flex items-center gap-3 rounded-2xl bg-slate-100 px-3.5 py-2.5 dark:bg-white/10' },
          h('span', { className: 'min-w-0 flex-1 truncate' }, h('strong', null, it.name || 'Unknown'), ` · ${dayShort(it.day)}`),
          h('span', { className: it.op === 'remove' ? 'shrink-0 font-bold text-rose-600 dark:text-rose-400' : 'shrink-0 font-bold tabular-nums' }, outOf(it)),
        ),
      ),
    ),
    preConfirm: runSync,
  })
  asking = false
  if (!res.confirmed) {
    snoozed = true // they will use the Sync now button when ready
    return
  }
  const { sent, refused, stopped } = res.value
  announce(sent, refused, stopped ? items.length : 0)
}
/** The Sync now / Try now buttons: always asks, even after "Not yet". */
export const syncNow = () => requestSync(false)

function announce(sent, refused, left = 0) {
  const saves = sent.filter((s) => s.op === 'save').length
  const removes = sent.length - saves
  const parts = [saves && `${saves} saved score${saves === 1 ? '' : 's'}`, removes && `${removes} removal${removes === 1 ? '' : 's'}`].filter(Boolean)
  if (refused.length) {
    swal.warning({
      title: sent.length ? 'Synced, but some were refused' : 'These could not be synced',
      text: `${sent.length ? `${parts.join(' and ')} reached the server (${listNames(sent)}). ` : ''}${refused.length} could not be saved: ${listNames(refused)}. Open the red bar at the top to review them.`,
      confirmText: 'OK',
    })
  } else {
    swal.success({
      title: left ? 'Some scores were sent' : 'Done. Everything is synced',
      text: `${parts.join(' and ')} made while you were offline ${sent.length === 1 ? 'is' : 'are'} now on the server: ${listNames(sent)}.${left ? ` The connection dropped again, so ${left} more ${left === 1 ? 'is' : 'are'} still waiting.` : ''}`,
      confirmText: 'Great',
      timer: 0, // stays until the person has read it
    })
  }
}

/** Discards the refused items (after the person has seen them). */
export function discardFailed() {
  failed = []
  persist()
  emit()
}
/** Puts the refused items back in the queue to try once more. */
export function retryFailed() {
  items = [...items, ...failed.map(({ reason, ...it }) => it)]
  failed = []
  persist()
  emit()
  requestSync(false)
}

/** The Sign out button: always asks, and warns when scores are still waiting to be sent (they only reach the server after the next sign-in). */
export async function confirmSignOut() {
  const waiting = items.length
  const ok = await swal.confirm(
    waiting
      ? {
          icon: 'warning',
          title: 'Some scores are not synced yet',
          text: `${waiting} score${waiting === 1 ? ' is' : 's are'} still waiting for a connection. They stay on this device and are sent the next time you sign in here with this account. Sign out anyway?`,
          confirmText: 'Sign out anyway',
          cancelText: 'Stay signed in',
          focus: 'cancel',
        }
      : { icon: 'question', title: 'Sign out?', text: 'You will need your email and password to get back in.', confirmText: 'Yes, sign out', cancelText: 'Stay signed in' },
  )
  if (ok) signOut()
}

/* ---------- wiring (call once from the page entry) ---------- */
let started = false
export function initOffline() {
  if (started) return
  started = true
  let lastUid = null
  const onAuth = () => {
    const id = getAuth().session?.user.id ?? null
    if (id === lastUid) return
    if (lastUid && !id) clearCache() // signed out: forget the remembered lists (waiting scores stay, see top of file)
    lastUid = id
    loadFor(id)
    if (id) requestSync(true)
  }
  subscribeAuth(onAuth)
  onAuth()

  window.addEventListener('online', () => {
    emit()
    snoozed = false // the signal just came back: ask again
    if (items.length) requestSync(true) // asks the evaluator to approve before anything is sent
    else {
      toast('ok', 'You are back online.')
      if (unreachable) probe()
    }
  })
  window.addEventListener('offline', emit)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && (items.length ? requestSync(true) : unreachable && probe()))
  // Another tab of this app changed the outbox.
  window.addEventListener('storage', (e) => uid && e.key === OUTBOX(uid) && !syncing && loadFor(uid))
  // Weak signal: the browser says "online" but requests fail. Keep trying quietly.
  setInterval(() => {
    if (!uid || isOffline()) return
    if (items.length) requestSync(true)
    else if (unreachable) probe()
  }, RETRY_MS)
}

/** One cheap request to find out whether the server can be reached again. */
async function probe() {
  try {
    const { error } = await withTimeout(supabase.from('leaderboard_pulse').select('changed_at').eq('id', 1).maybeSingle())
    if (!error || !/failed to fetch|network|timeout|fetch/i.test(error.message)) markReachable()
  } catch { /* still unreachable */ }
}
