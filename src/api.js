// All database access lives here. Row Level Security in the database is the real gatekeeper;
// these helpers just shape requests and keep error messages free of internals.
// Every function takes a `kind` from KINDS (student or lab) so both evaluations share one code path.
import { supabase } from './supabase.js'
import { getAuth } from './auth.js'
import { COMMENT_MAX } from './criteria.js'
import { rankRows } from './ranking.js'

// Lightweight "data changed" signal so the leaderboard refreshes after a save.
const listeners = new Set()
export const onDataChanged = (fn) => (listeners.add(fn), () => listeners.delete(fn))
const emitChanged = () => listeners.forEach((fn) => fn())

/**
 * Thrown when a request could not reach the server (no signal, timeout) or must wait for the login to refresh.
 * Nothing was refused: the same request is safe to try again later, which is what the offline queue does.
 */
export class NetworkError extends Error {
  constructor(message = 'You appear to be offline.') {
    super(message)
    this.name = 'NetworkError'
  }
}
const NETWORK_TEXT = /failed to fetch|networkerror|network request failed|load failed|fetch failed|network error|err_internet|timed out|timeout|aborted/i
const EXPIRED_LOGIN = /jwt (is )?expired|invalid jwt/i
/** True when the failure is "could not reach the server" rather than "the server said no". */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false
export const looksUnreachable = (error) => isOffline() || (!error?.code && NETWORK_TEXT.test(error?.message ?? ''))

function fail(error, fallback) {
  if (error) console.error(error.code || '', error.message)
  if (looksUnreachable(error)) throw new NetworkError('You appear to be offline. Check your connection and try again.')
  if (/no semester is running/i.test(error?.message ?? '')) throw new Error('No semester is running. Ask the Super Evaluator to start one.')
  if (error?.code === 'PGRST301' || EXPIRED_LOGIN.test(error?.message ?? '')) throw new NetworkError('Your login is refreshing. Try again in a moment.')
  throw new Error(fallback)
}

export const cleanName = (s) => String(s ?? '').trim().replace(/\s+/g, ' ')
const nameKey = (s) => cleanName(s).toLowerCase()

// ---------- public ----------
/** `range` = { from, to } as YYYY-MM-DD (either may be null = open ended; both null = all time). */
export async function fetchLeaderboard(kind, range = {}) {
  const { data, error } = await supabase.rpc(kind.rpc, { p_from: range.from || null, p_to: range.to || null })
  if (error) fail(error, 'Could not load the leaderboard. Please try again.')
  // rankRows drops zero totals ("not scored") and recomputes ranks, so the board is right even while the
  // database function is older than the app.
  return rankRows(
    (data ?? []).map((r) => ({
      rank: Number(r.rank),
      id: r[kind.fk],
      name: r[kind.nameColumn],
      overall: Number(r.overall),
      scores: Object.fromEntries(kind.criteria.map((c) => [c.key, Number(r[`avg_${c.key}`])])),
      raters: Number(r.raters),
      raterTotal: Number(r.rater_total),
      days: Number(r.days ?? 0),
    })),
  )
}

// ---------- activity history ----------
const mapActivity = (r) => ({
  id: Number(r.id),
  at: r.happened_at,
  supervisorId: r.supervisor_id,
  name: r.supervisor_name || '',
  kind: r.kind,
  subject: r.subject_name,
  day: r.score_date, // the day the score is FOR (may differ from when it was typed)
  action: r.action,
})

/** Who scored / updated / removed what, and when (newest first). Never includes the points. */
export async function fetchActivity(limit = 60) {
  const { data, error } = await supabase.rpc('recent_activity', { p_limit: limit })
  if (error) fail(error, 'Could not load recent activity.')
  return (data ?? []).map(mapActivity)
}

/**
 * The whole history, one page at a time. Sorting, filtering and searching happen in the database, so it stays
 * fast however long the history grows. sort: 'newest' | 'oldest' | 'evaluator' | 'person'; kind: 'student' | 'lab' | null.
 */
export async function fetchActivityPage({ limit = 12, offset = 0, sort = 'newest', search = '', kind = null } = {}) {
  const { data, error } = await supabase.rpc('activity_page', {
    p_limit: limit,
    p_offset: offset,
    p_sort: sort,
    p_search: search.trim() || null,
    p_kind: kind,
  })
  if (error) fail(error, 'Could not load the history.')
  const rows = (data ?? []).map(mapActivity)
  return { rows, total: data?.length ? Number(data[0].total) : 0 }
}

// ---------- live updates ----------
/** The "something changed" timestamp (see schema.sql, leaderboard_pulse). null = not available. */
export async function fetchPulse() {
  const { data, error } = await supabase.from('leaderboard_pulse').select('changed_at').eq('id', 1).maybeSingle()
  return error ? null : (data?.changed_at ?? null)
}

// ONE shared Realtime channel, however many parts of the page listen (leaderboard, activity feed, ...).
// A second `.on()` after `subscribe()` throws, so listeners are kept in a set and the channel is opened for the
// first listener and closed with the last.
const pingListeners = new Set()
let pingChannel = null

/** Calls `onPing` the instant the pulse changes (Supabase Realtime). Returns an unsubscribe function. */
export function subscribeLive(onPing) {
  pingListeners.add(onPing)
  if (!pingChannel) {
    pingChannel = supabase
      .channel('leaderboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leaderboard_pulse' }, () => pingListeners.forEach((fn) => fn()))
      .subscribe()
  }
  return () => {
    pingListeners.delete(onPing)
    if (pingListeners.size === 0 && pingChannel) {
      supabase.removeChannel(pingChannel)
      pingChannel = null
    }
  }
}

// ---------- students and laboratories ----------
export async function listEntities(kind, { activeOnly = false } = {}) {
  let q = supabase.from(kind.entityTable).select(`id, ${kind.nameColumn}, active, created_at`).order(kind.nameColumn)
  if (activeOnly) q = q.eq('active', true)
  const { data, error } = await q
  if (error) fail(error, `Could not load ${kind.plural}.`)
  return data.map((r) => ({ id: r.id, name: r[kind.nameColumn], active: r.active, created_at: r.created_at }))
}

export async function addEntity(kind, name) {
  const n = cleanName(name)
  if (!n || n.length > 80) throw new Error('Enter a name up to 80 characters.')
  const { error } = await supabase.from(kind.entityTable).insert({ [kind.nameColumn]: n })
  if (error) fail(error, error.code === '23505' ? `“${n}” is already on the list.` : `Could not add the ${kind.singular}.`)
  emitChanged()
}

/** Adds only the names that are not already on the list (any case). Returns what happened. */
export async function importNames(kind, names) {
  const existing = new Set((await listEntities(kind)).map((e) => nameKey(e.name)))
  const seen = new Set()
  const fresh = []
  for (const raw of names) {
    const n = cleanName(raw)
    const k = nameKey(n)
    if (!n || n.length > 80 || seen.has(k)) continue
    seen.add(k)
    if (!existing.has(k)) fresh.push(n)
  }
  for (let i = 0; i < fresh.length; i += 100) {
    const rows = fresh.slice(i, i + 100).map((n) => ({ [kind.nameColumn]: n }))
    const { error } = await supabase.from(kind.entityTable).insert(rows)
    if (error) fail(error, 'Could not save the import. Nothing after this point was added; try again.')
  }
  if (fresh.length) emitChanged()
  return { added: fresh.length, skipped: names.length - fresh.length }
}

export async function renameEntity(kind, id, name) {
  const n = cleanName(name)
  if (!n || n.length > 80) throw new Error('Enter a name up to 80 characters.')
  const { error } = await supabase.from(kind.entityTable).update({ [kind.nameColumn]: n }).eq('id', id)
  if (error) fail(error, error.code === '23505' ? `“${n}” is already on the list.` : 'Could not rename. Please try again.')
  emitChanged()
}

/** Permanently removes the name AND every score recorded for it (database cascade). */
export async function deleteEntity(kind, id) {
  const { error } = await supabase.from(kind.entityTable).delete().eq('id', id)
  if (error) fail(error, `Could not delete the ${kind.singular}.`)
  emitChanged()
}

export async function setEntityActive(kind, id, active) {
  const { error } = await supabase.from(kind.entityTable).update({ active }).eq('id', id)
  if (error) fail(error, `Could not update the ${kind.singular}.`)
  emitChanged()
}

// ---------- supervisors ----------
const evalColumns = (kind) => [kind.fk, 'score_date', 'comment', ...kind.criteria.map((c) => c.key)].join(',')

// ---------- semesters ("terms"), see supabase/schema.sql
/**
 * The running semester: { supported, term }. term = { id, name, started_at } or null when none is running.
 * supported = false when the database has not been updated with the semester functions yet (the app then behaves as before).
 */
export async function fetchCurrentTerm() {
  const { data, error } = await supabase.rpc('current_term')
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(error.message ?? '')) return { supported: false, term: null }
    fail(error, 'Could not check the semester.')
  }
  return { supported: true, term: data?.[0] ?? null }
}

const termOf = (r) => ({ id: r.id, name: r.name, startedAt: r.started_at, endedAt: r.ended_at, isOpen: r.is_open })

export async function startTerm(name) {
  const { data, error } = await supabase.rpc('start_term', { p_name: name })
  if (error) fail(error, error.message || 'Could not start the semester.')
  emitChanged()
  return data
}
/** Ends the running semester; returns the saved results { student: [...], lab: [...], evaluators, scores }. */
export async function endTerm(note = '') {
  const { data, error } = await supabase.rpc('end_term', { p_note: note })
  if (error) fail(error, error.message || 'Could not end the semester.')
  emitChanged()
  return data
}
export async function reopenTerm(id) {
  const { error } = await supabase.rpc('reopen_term', { p_id: id })
  if (error) fail(error, error.message || 'Could not reopen the semester.')
  emitChanged()
}
export async function listTerms() {
  const { data, error } = await supabase.rpc('list_terms')
  if (error) fail(error, 'Could not load the semesters.')
  return (data ?? []).map((r) => ({ ...termOf(r), scores: r.scores, bestStudent: r.best_student ?? [], bestLab: r.best_lab ?? [] }))
}
export async function getTerm(id) {
  const { data, error } = await supabase.rpc('get_term', { p_id: id })
  if (error) fail(error, 'Could not load the semester.')
  const r = data?.[0]
  if (!r) throw new Error('That semester was not found.')
  return { ...termOf(r), note: r.note, summary: r.summary, startedBy: r.started_by_name, endedBy: r.ended_by_name }
}
export async function termScores(id) {
  const { data, error } = await supabase.rpc('term_scores', { p_id: id })
  if (error) fail(error, 'Could not load the scores.')
  return data ?? []
}

/** This supervisor's scores for one DAY, keyed by person / laboratory. Only the running semester's. */
export async function listMyEvaluations(kind, day) {
  const uid = getAuth().session?.user.id
  const cur = await fetchCurrentTerm()
  if (cur.supported && !cur.term) return {}
  let query = supabase.from(kind.evalTable).select(evalColumns(kind)).eq('supervisor_id', uid).eq('score_date', day)
  if (cur.term) query = query.eq('term_id', cur.term.id)
  const { data, error } = await query
  if (error) fail(error, 'Could not load your scores.')
  return Object.fromEntries(data.map((r) => [r[kind.fk], r]))
}

/**
 * This supervisor's earlier scores (newest first per person), so they can see what they gave before.
 * Only their own rows come back (row level security), limited to `sinceDay` onward to keep it small.
 */
export async function listMyHistory(kind, sinceDay) {
  const uid = getAuth().session?.user.id
  const cur = await fetchCurrentTerm()
  if (cur.supported && !cur.term) return {}
  let query = supabase.from(kind.evalTable).select(evalColumns(kind)).eq('supervisor_id', uid).gte('score_date', sinceDay)
  if (cur.term) query = query.eq('term_id', cur.term.id) // a new semester starts without the old semester's scores
  const { data, error } = await query.order('score_date', { ascending: false }).limit(5000)
  if (error) fail(error, 'Could not load your earlier scores.')
  const byEntity = {}
  for (const r of data) (byEntity[r[kind.fk]] ??= []).push({ ...r, date: r.score_date })
  return byEntity
}

/** Checks and rounds one evaluation's scores. Throws a plain Error naming the problem. Used before saving AND before queuing. */
export function buildEvaluationValues(kind, scores, comment) {
  const values = { comment: String(comment ?? '').trim().slice(0, COMMENT_MAX) || null }
  for (const c of kind.criteria) {
    const v = Number(scores[c.key])
    if (scores[c.key] === '' || !Number.isFinite(v) || v < 0 || v > c.max) {
      throw new Error(`Enter a score from 0 to ${c.max} for every criterion.`)
    }
    values[c.key] = Math.round(v * 100) / 100
  }
  return values
}

export async function saveEvaluation({ kind, entityId, day, scores, comment }) {
  const uid = getAuth().session?.user.id
  const values = buildEvaluationValues(kind, scores, comment)
  const row = { [kind.fk]: entityId, supervisor_id: uid, score_date: day, ...values }
  const table = () => supabase.from(kind.evalTable)

  // 1) Update the day's existing score, if there is one. Correcting an OLD day must work, and the database only
  //    lets NEW scores be created for today/yesterday. (A single "upsert" would be checked as an insert first
  //    and could refuse an old day.)
  const upd = await table().update(values).eq(kind.fk, entityId).eq('supervisor_id', uid).eq('score_date', day).select(kind.fk)
  if (upd.error) fail(upd.error, 'Could not save. Check your connection and try again.')
  if (upd.data?.length) {
    emitChanged()
    return row
  }
  // 2) Nothing to update: create it.
  const ins = await table().insert(row)
  if (ins.error?.code === '23505') {
    // Saved from another tab at the same moment: it exists now, so update it instead.
    const again = await table().update(values).eq(kind.fk, entityId).eq('supervisor_id', uid).eq('score_date', day)
    if (again.error) fail(again.error, 'Could not save. Check your connection and try again.')
  } else if (ins.error) {
    fail(ins.error, 'Could not save. New scores can only be added for today and yesterday.')
  }
  emitChanged()
  return row
}

/** Removes this supervisor's own score for one person / laboratory on one day. Others' scores are untouched. */
export async function removeEvaluation({ kind, entityId, day }) {
  const uid = getAuth().session?.user.id
  const { error } = await supabase.from(kind.evalTable).delete().eq(kind.fk, entityId).eq('supervisor_id', uid).eq('score_date', day)
  if (error) fail(error, 'Could not remove the score. Please try again.')
  emitChanged()
}

// ---------- progress (Manage page) ----------
/** Per supervisor: how many students and laboratories they scored on `day`. Counts only, never scores. */
export async function ratingProgress(day) {
  const { data, error } = await supabase.rpc('scoring_progress', { p_day: day })
  if (error) fail(error, 'Could not load progress.')
  return (data ?? []).map((r, i) => ({
    id: r.supervisor_id,
    name: r.supervisor_name || `Supervisor ${i + 1}`,
    student: r.students_done,
    lab: r.labs_done,
  }))
}

// ---------- accounts (only the one account flagged can_create_evaluators; enforced in the database) ----------
/** Creates a ready-to-use supervisor account with a temporary password. Returns the new account's id. */
export async function createEvaluator({ email, password, fullName }) {
  const { data, error } = await supabase.rpc('create_evaluator', { p_email: email, p_password: password, p_full_name: fullName ?? '' })
  if (error) {
    console.error(error.code || '', error.message)
    // Messages raised by our own checks (P0001) are written for people; permission errors get a fixed text.
    if (error.code === '42501') throw new Error('Only the designated account can create evaluator accounts.')
    if (error.code === 'P0001') throw new Error(error.message)
    throw new Error('Could not create the account. Please try again.')
  }
  return data
}

/** Every account with its email and how many scores it owns. Empty unless you are the designated account. */
export async function listEvaluators() {
  const { data, error } = await supabase.rpc('list_evaluators')
  if (error) fail(error, 'Could not load the accounts.')
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.full_name || '',
    email: r.email,
    role: r.role,
    lastSignIn: r.last_sign_in_at,
    scores: Number(r.scores),
    isMe: r.is_me,
  }))
}

/** Deletes an evaluator account (and, when `deleteScores`, the scores it owns). The database enforces who may. */
export async function deleteEvaluator(id, { deleteScores = false } = {}) {
  const { error } = await supabase.rpc('delete_evaluator', { p_id: id, p_delete_scores: deleteScores })
  if (error) {
    console.error(error.code || '', error.message)
    if (error.code === '42501') throw new Error('Only the designated account can delete accounts.')
    if (error.code === 'P0001') throw new Error(error.message) // our own checks are written for people
    throw new Error('Could not delete the account. Please try again.')
  }
  emitChanged()
}
