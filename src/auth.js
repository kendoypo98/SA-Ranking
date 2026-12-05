// Tiny framework-neutral auth store shared by React (useSyncExternalStore) and Vue.
import { supabase, configured } from './supabase.js'
import { isIdleExpired, setRemembered, touch, watchIdle } from './session.js'
import { emailLimitError, isEmailRateLimit } from './authErrors.js'

let state = { ready: false, session: null, profile: null, recovery: false, reason: null }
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
  // A session left behind after a long idle period (e.g. tab restored days later) is ended, not resumed.
  if (data.session && isIdleExpired()) {
    await supabase.auth.signOut()
    set({ ready: true, session: null, profile: null, reason: 'idle' })
  } else {
    if (data.session) touch(true)
    set({ ready: true, session: data.session, profile: await loadProfile(data.session) })
  }
  watchIdle(() => state.session && signOut('idle'))

  supabase.auth.onAuthStateChange((event, session) => {
    // Defer: calling supabase inside this callback synchronously can deadlock.
    setTimeout(async () => {
      const profile = await loadProfile(session)
      set({ session, profile, recovery: event === 'PASSWORD_RECOVERY' ? true : state.recovery && !!session })
    }, 0)
  })
}

/** Re-reads the signed-in user's profile (after they edit it) so every screen shows the new name. */
export async function refreshProfile() {
  set({ profile: await loadProfile(state.session) })
}

export async function changeName(name) {
  const full_name = name.trim().replace(/\s+/g, ' ')
  if (!full_name || full_name.length > 80) throw new Error('Enter a name up to 80 characters.')
  const { error } = await supabase.from('profiles').update({ full_name }).eq('id', state.session.user.id)
  if (error) {
    console.error(error.code || '', error.message)
    throw new Error('Could not update your name. Please try again.')
  }
  await refreshProfile()
}

/** Supabase emails a confirmation link to the NEW address; the change only applies once it is opened. */
export async function changeEmail(current, newEmail) {
  const email = state.session?.user.email
  if (!email) throw new Error('You are not signed in.')
  const next = newEmail.trim()
  if (next.toLowerCase() === email.toLowerCase()) throw new Error('That is already your email address.')
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current })
  if (authError) throw new Error('Your current password is not correct.')
  // The confirmation link brings the user back to the evaluator page (it must be listed under Redirect URLs).
  const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: `${window.location.origin}/evaluator` })
  if (error) {
    if (isEmailRateLimit(error)) throw emailLimitError()
    throw new Error(error.message || 'Could not change your email address.')
  }
}

export async function signIn(email, password, remember = false) {
  setRemembered(remember) // decides where the new session is stored (see session.js)
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error('Invalid email or password.')
  touch(true)
  set({ reason: null })
}

/** `reason` is shown on the sign-in screen, e.g. 'idle' after an inactivity sign-out. */
export async function signOut(reason = null) {
  await supabase.auth.signOut()
  set({ session: null, profile: null, recovery: false, reason })
}

/** Ends this session and every other one (other devices and browsers) for this account. */
export async function signOutEverywhere() {
  await supabase.auth.signOut({ scope: 'global' })
  set({ session: null, profile: null, recovery: false, reason: null })
}

export async function sendPasswordReset(email) {
  // The link must come back to the EVALUATOR page: the public leaderboard cannot finish a password reset.
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/evaluator` })
  // Only the (account-independent) rate limit is reported. Every other outcome looks the same, so the form
  // cannot be used to discover which emails have accounts.
  if (error && isEmailRateLimit(error)) throw emailLimitError()
}

/** Settings > change password: re-checks the current password first, then sets the new one. */
export async function changePassword(current, next) {
  const email = state.session?.user.email
  if (!email) throw new Error('You are not signed in.')
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current })
  if (authError) throw new Error('Your current password is not correct.')
  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) throw new Error(error.message || 'Could not update your password.')
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message || 'Could not update password.')
  set({ recovery: false })
}
