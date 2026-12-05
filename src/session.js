// Session policy for the evaluator page.
//
//  * "Keep me signed in" OFF (default): the session lives in sessionStorage, so it ends when the tab
//    closes (and a refresh keeps you signed in). Shared lab computers stay safe.
//  * "Keep me signed in" ON: the session lives in localStorage and survives restarts.
//  * Either way, inactivity signs you out: 30 minutes (off) or 7 days (on). Activity is recorded in
//    localStorage, so the limit is also enforced when the page is reopened after a long break.
//
// The Supabase client uses `authStorage` below (see supabase.js). Access tokens themselves still expire
// quickly and are refreshed automatically; their lifetime is set in the Supabase dashboard.

const REMEMBER = 'sa-remember'
const ACTIVE = 'sa-last-active'
export const IDLE_SHORT_MS = 30 * 60 * 1000
export const IDLE_LONG_MS = 7 * 24 * 60 * 60 * 1000

const wrap = (area) => ({
  get: (k) => { try { return area().getItem(k) } catch { return null } },
  set: (k, v) => { try { area().setItem(k, v) } catch { /* storage blocked */ } },
  del: (k) => { try { area().removeItem(k) } catch { /* ignore */ } },
})
const local = wrap(() => localStorage)
const tab = wrap(() => sessionStorage)

export const isRemembered = () => local.get(REMEMBER) === '1'
export const setRemembered = (on) => (on ? local.set(REMEMBER, '1') : local.del(REMEMBER))
export const idleLimit = () => (isRemembered() ? IDLE_LONG_MS : IDLE_SHORT_MS)

// PKCE needs its one-time "code verifier" in shared storage: the password-reset email link opens a NEW tab,
// which cannot see this tab's sessionStorage.
const shared = (key) => key.endsWith('-code-verifier')

export const authStorage = {
  getItem: (key) => (shared(key) ? local.get(key) : tab.get(key) ?? local.get(key)),
  setItem(key, value) {
    if (shared(key) || isRemembered()) {
      local.set(key, value)
      if (!shared(key)) tab.del(key)
    } else {
      tab.set(key, value)
      local.del(key) // never leave an old "remembered" copy behind
    }
  },
  removeItem(key) {
    local.del(key)
    tab.del(key)
  },
}

/* ---------- inactivity ---------- */
let lastWrite = 0
export function touch(force = false) {
  const now = Date.now()
  if (force || now - lastWrite > 15_000) {
    lastWrite = now
    local.set(ACTIVE, String(now))
  }
}
export const idleFor = () => {
  const t = Number(local.get(ACTIVE))
  return t ? Date.now() - t : 0
}
export const isIdleExpired = () => idleFor() > idleLimit()

let watching = false
/** Calls `onExpire` once the user has been inactive for longer than the limit. Safe to call repeatedly. */
export function watchIdle(onExpire) {
  if (watching) return
  watching = true
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
    window.addEventListener(ev, () => touch(), { passive: true })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isIdleExpired()) onExpire()
  })
  setInterval(() => isIdleExpired() && onExpire(), 30_000)
}

export function describeLimit() {
  return isRemembered()
    ? 'You stay signed in on this device until you sign out, or after 7 days without using the app.'
    : 'You are signed out when you close this tab, or after 30 minutes without using the app.'
}

/**
 * Removes every stored Supabase login token (this tab's and the remembered one). Sign-out calls this as a last
 * step: supabase-js keeps the token when the server cannot be reached, which would silently sign the person
 * back in on the next page load.
 */
export function clearStoredSession() {
  for (const store of [localStorage, sessionStorage]) {
    try {
      for (const key of Object.keys(store)) if (/^sb-.+-auth-token$/.test(key)) store.removeItem(key)
    } catch { /* storage blocked: nothing to clear */ }
  }
}
