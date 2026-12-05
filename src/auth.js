// Tiny framework-neutral auth store shared by React (useSyncExternalStore) and Vue.
import { supabase, configured } from './supabase.js'

let state = { ready: false, session: null, profile: null, recovery: false }
const subs = new Set()

export const getAuth = () => state
export function subscribeAuth(fn) {
  subs.add(fn)
  return () => subs.delete(fn)
}
function set(patch) {
  state = { ...state, ...patch } // new object each time so React sees the change
  subs.forEach((fn) => fn())
}

async function loadProfile(session) {
  if (!session) return null
  const { data } = await supabase.from('profiles').select('id, full_name, role').eq('id', session.user.id).maybeSingle()
  return data ?? null
}

export async function initAuth() {
  if (!configured) return set({ ready: true })
  const { data } = await supabase.auth.getSession()
  set({ ready: true, session: data.session, profile: await loadProfile(data.session) })

  supabase.auth.onAuthStateChange((event, session) => {
    // Defer: calling supabase inside this callback synchronously can deadlock.
    setTimeout(async () => {
      const profile = await loadProfile(session)
      set({ session, profile, recovery: event === 'PASSWORD_RECOVERY' ? true : state.recovery && !!session })
    }, 0)
  })
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error('Invalid email or password.')
}

export async function signOut() {
  await supabase.auth.signOut()
  set({ session: null, profile: null, recovery: false })
}

export async function sendPasswordReset(email) {
  // Always report success so the form cannot be used to discover which emails have accounts.
  await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message || 'Could not update password.')
  set({ recovery: false })
}
