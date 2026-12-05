// Tiny framework-neutral auth store shared by React (useSyncExternalStore) and Vue.
import { supabase, configured } from './supabase.js'
import { clearStoredSession, isIdleExpired, setRemembered, touch, watchIdle } from './session.js'
import { PLACEHOLDER_EMAIL_MESSAGE, emailLimitError, isEmailRateLimit, isInvalidEmailError, isPlaceholderEmail } from './authErrors.js'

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

/**
 * The signed-in user's profile. It asks for the newer `can_create_evaluators` column first and falls back to
 * the older columns, so the app keeps working (instead of locking everyone out) if the database has not been
 * updated yet. `client` is injectable for tests.
 */
export async function loadProfile(session, client = supabase) {
  if (!session) return null
  // The last good profile is remembered on this device (wiped at sign-out), so the page still opens without signal.
  const key = `sa-cache:${session.user.id}:profile`
  const saved = () => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
  if (typeof navigator !== 'undefined' && navigator.onLine === false && saved()) return saved()
  const ask = (cols) => client.from('profiles').select(cols).eq('id', session.user.id).maybeSingle()
  const full = await ask('id, full_name, role, can_create_evaluators')
  let profile
  if (!full.error) profile = full.data ?? null
  else profile = (await ask('id, full_name, role')).data ?? null
  if (profile) { try { localStorage.setItem(key, JSON.stringify(profile)) } catch { /* ignore */ } }
  return profile ?? saved()
}

export async function initAuth() {
  if (!configured) return set({ ready: true })
  const { data } = await supabase.auth.getSession()
  // A session left behind after a long idle period (e.g. tab restored days later) is ended, not resumed.
  if (data.session && isIdleExpired()) {
    await endSession('local')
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

/**
 * Changes the sign-in email. Returns { direct }.
 *  - Real address: Supabase emails a confirmation link; the change applies once it is opened (direct: false).
 *  - Placeholder address (example.com ...): it cannot receive that link and Supabase refuses to mail it ("Email address
 *    ... is invalid"), so the database changes it straight away after re-checking the password (direct: true).
 */
export async function changeEmail(current, newEmail) {
  const email = state.session?.user.email
  if (!email) throw new Error('You are not signed in.')
  const next = newEmail.trim()
  if (next.toLowerCase() === email.toLowerCase()) throw new Error('That is already your email address.')

  if (isPlaceholderEmail(email)) {
    const { error } = await supabase.rpc('change_my_email', { p_new_email: next, p_password: current })
    if (error) {
      if (error.code === 'P0001') throw new Error(error.message) // our own checks are written for people
      console.error(error.code || '', error.message)
      if (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '')) {
        throw new Error('This needs a database update: run the latest supabase/schema.sql in Supabase, then try again.')
      }
      throw new Error('Could not change your email address. Please try again.')
    }
    try { await supabase.auth.refreshSession() } catch { /* the new address shows after the next refresh */ }
    return { direct: true }
  }

  if (isPlaceholderEmail(next)) throw new Error(PLACEHOLDER_EMAIL_MESSAGE)
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current })
  if (authError) throw new Error('Your current password is not correct.')
  // The confirmation link brings the user back to the evaluator page (it must be listed under Redirect URLs).
  const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: `${window.location.origin}/evaluator` })
  if (error) {
    if (isEmailRateLimit(error)) throw emailLimitError()
    if (isInvalidEmailError(error)) throw new Error(PLACEHOLDER_EMAIL_MESSAGE)
    throw new Error(error.message || 'Could not change your email address.')
  }
  return { direct: false }
}

export async function signIn(email, password, remember = false) {
  setRemembered(remember) // decides where the new session is stored (see session.js)
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error('Invalid email or password.')
  touch(true)
  set({ reason: null })
}

const SERVER_WAIT_MS = 4000 // never make someone wait longer than this on a slow or unreachable server

/**
 * Ends the session on the server (bounded wait) and then ALWAYS removes the stored token from this browser.
 * supabase-js leaves the token in place when the server errors or cannot be reached, which would sign the
 * person straight back in on reload. Returns true when the server confirmed the sign-out.
 *   scope 'local'  = this device only          scope 'global' = every device
 */
async function endSession(scope) {
  let confirmed = true
  try {
    const wait = new Promise((resolve) => setTimeout(() => resolve({ error: { message: 'timeout' } }), SERVER_WAIT_MS))
    const { error } = await Promise.race([supabase.auth.signOut({ scope }), wait])
    confirmed = !error
  } catch {
    confirmed = false
  }
  clearStoredSession()
  return confirmed
}

/**
 * Signs out THIS device. The screen changes at once; the server is told in the background. (supabase-js signs
 * out every device by default, so the scope is explicit.) `reason` is shown on the sign-in screen, e.g. 'idle'.
 */
export async function signOut(reason = null) {
  set({ session: null, profile: null, recovery: false, reason })
  await endSession('local')
}

/**
 * Signs out every device. If the server cannot be reached the other devices stay signed in, so the sign-in
 * screen says so ('partial') instead of pretending it worked. Returns true when all devices were signed out.
 */
export async function signOutEverywhere() {
  const everywhere = await endSession('global')
  set({ session: null, profile: null, recovery: false, reason: everywhere ? null : 'partial' })
  return everywhere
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
  // temp_password is only a reminder banner for accounts created with a temporary password (see schema.sql)
  const { error } = await supabase.auth.updateUser({ password: next, data: { temp_password: false } })
  if (error) throw new Error(error.message || 'Could not update your password.')
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message || 'Could not update password.')
  set({ recovery: false })
}
