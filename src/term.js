// The running semester, shared by every screen (see supabase/schema.sql, "semesters").
//   state.ready     false until the first answer
//   state.supported false when the database has no semester functions yet (the app then ignores semesters)
//   state.term      { id, name, started_at } or null (none running: scoring is on hold, the leaderboard is empty)
import { useSyncExternalStore } from 'react'
import { fetchCurrentTerm, subscribeLive } from './api.js'
import { configured } from './supabase.js'

let state = { ready: false, supported: true, term: null }
const subs = new Set()
const set = (next) => {
  if (next.ready === state.ready && next.supported === state.supported && next.term?.id === state.term?.id && next.term?.name === state.term?.name) return
  state = next
  subs.forEach((fn) => fn())
}
let started = false

export async function refreshTerm() {
  if (!configured) return
  try {
    const { supported, term } = await fetchCurrentTerm()
    set({ ready: true, supported, term })
  } catch { /* offline: keep what we knew */ }
}

/** Starts following the semester (once): on load, whenever the live pulse fires, on focus, and every minute. */
export function startTermWatch() {
  if (started) return
  started = true
  refreshTerm()
  subscribeLive(refreshTerm)
  window.addEventListener('focus', refreshTerm)
  setInterval(refreshTerm, 60_000)
}

export const getTermState = () => state
export function useTerm() {
  return useSyncExternalStore((fn) => (subs.add(fn), () => subs.delete(fn)), getTermState)
}
/** True only when we KNOW no semester is running (never while loading or on an old database). */
export const noSemester = (t) => t.ready && t.supported && !t.term
