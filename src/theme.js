// Light/dark theme: follows the system until the user picks one, then remembers it.
const KEY = 'sa-theme'

export function currentTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function apply(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0f172a' : '#4f46e5')
}

export function initTheme() {
  let saved = null
  try { saved = localStorage.getItem(KEY) } catch { /* storage blocked: fall back to system */ }
  apply(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
}

export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark'
  apply(next)
  try { localStorage.setItem(KEY, next) } catch { /* ignore */ }
  return next
}
