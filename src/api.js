// All database access lives here. Row Level Security in the database is the real gatekeeper;
// these helpers just shape requests and keep error messages free of internals.
import { supabase } from './supabase.js'
import { getAuth } from './auth.js'
import { CRITERIA, COMMENT_MAX } from './criteria.js'

// Lightweight "data changed" signal so the leaderboard refreshes after a save.
const listeners = new Set()
export const onDataChanged = (fn) => (listeners.add(fn), () => listeners.delete(fn))
const emitChanged = () => listeners.forEach((fn) => fn())

function fail(error, fallback) {
  if (error) console.error(error.code || '', error.message)
  throw new Error(fallback)
}

// ---------- public ----------
export async function fetchLeaderboard(period) {
  const { data, error } = await supabase.rpc('leaderboard', { p_period: period || null })
  if (error) fail(error, 'Could not load the leaderboard. Please try again.')
  return (data ?? []).map((r) => ({
    rank: Number(r.rank),
    studentId: r.student_id,
    name: r.full_name,
    overall: Number(r.overall),
    criteria: Object.fromEntries(CRITERIA.map((c) => [c.key, Number(r[`avg_${c.key}`])])),
    raters: Number(r.raters),
    raterTotal: Number(r.rater_total),
  }))
}

// ---------- supervisors ----------
export async function listActiveStudents() {
  const { data, error } = await supabase.from('students').select('id, full_name').eq('active', true).order('full_name')
  if (error) fail(error, 'Could not load students.')
  return data
}

export async function listMyEvaluations(period) {
  const uid = getAuth().session?.user.id
  const cols = ['student_id', 'comment', ...CRITERIA.map((c) => c.key)].join(',')
  const { data, error } = await supabase.from('evaluations').select(cols).eq('supervisor_id', uid).eq('period', period)
  if (error) fail(error, 'Could not load your ratings.')
  return Object.fromEntries(data.map((r) => [r.student_id, r]))
}

export async function saveEvaluation({ studentId, period, ratings, comment }) {
  const uid = getAuth().session?.user.id
  const row = { student_id: studentId, supervisor_id: uid, period, comment: comment.trim().slice(0, COMMENT_MAX) || null }
  for (const c of CRITERIA) {
    const v = Number(ratings[c.key])
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error('Please rate every criterion from 1 to 5 stars.')
    row[c.key] = v
  }
  const { error } = await supabase.from('evaluations').upsert(row, { onConflict: 'student_id,supervisor_id,period' })
  if (error) fail(error, 'Could not save. Check your connection and try again.')
  emitChanged()
  return row
}

// ---------- admin ----------
export async function listAllStudents() {
  const { data, error } = await supabase.from('students').select('id, full_name, active').order('full_name')
  if (error) fail(error, 'Could not load students.')
  return data
}

export async function addStudent(name) {
  const full_name = name.trim().replace(/\s+/g, ' ')
  if (!full_name || full_name.length > 80) throw new Error('Enter a name up to 80 characters.')
  const { error } = await supabase.from('students').insert({ full_name })
  if (error) fail(error, 'Could not add the student.')
  emitChanged()
}

export async function setStudentActive(id, active) {
  const { error } = await supabase.from('students').update({ active }).eq('id', id)
  if (error) fail(error, 'Could not update the student.')
  emitChanged()
}

export async function ratingProgress(period) {
  const [sup, evs] = await Promise.all([
    supabase.from('profiles').select('id, full_name').eq('role', 'supervisor').order('full_name'),
    supabase.from('evaluations').select('supervisor_id, student_id').eq('period', period),
  ])
  if (sup.error || evs.error) fail(sup.error || evs.error, 'Could not load progress.')
  return sup.data.map((s, i) => ({
    id: s.id,
    name: s.full_name || `Supervisor ${i + 1}`,
    done: evs.data.filter((e) => e.supervisor_id === s.id).length,
  }))
}
