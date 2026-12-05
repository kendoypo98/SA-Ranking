import { useState } from 'react'
import { LogOut, Moon, Sun, Trophy } from 'lucide-react'
import { signOut } from './auth.js'
import { currentTheme, toggleTheme } from './theme.js'
import { useAuth } from './hooks.js'
import { Avatar, Toaster, cx } from './ui.jsx'

export const SITE_NAME = 'Student Assistant Evaluation'

export function ThemeButton() {
  const [theme, setTheme] = useState(currentTheme)
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button
      type="button"
      onClick={() => setTheme(toggleTheme())}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className="grid size-10 place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

function Account() {
  const auth = useAuth()
  if (!auth.session) return null
  const who = auth.profile?.full_name || auth.session.user.email || ''
  return (
    <>
      <span className="hidden items-center gap-2 pl-2 md:flex">
        <Avatar name={who} size="sm" />
        <span className="max-w-36 truncate text-sm font-semibold">{who}</span>
      </span>
      <button
        type="button"
        onClick={() => signOut()}
        className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Sign out</span>
        <span className="sr-only sm:hidden">Sign out</span>
      </button>
    </>
  )
}

/**
 * Page chrome shared by both pages. `tabs` is empty on the public leaderboard (no navigation at all);
 * `account` shows the signed-in user + sign out on the evaluator page.
 */
export default function Shell({ tabs = [], route, account = false, children }) {
  const showTabs = tabs.length > 1
  return (
    <div className={cx('min-h-dvh', showTabs && 'pb-24 sm:pb-0')}>
      <a
        href="#main"
        onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30">
              <Trophy className="size-[18px]" aria-hidden="true" />
            </span>
            <span className="text-[15px] font-extrabold leading-tight tracking-tight sm:text-lg">{SITE_NAME}</span>
          </span>

          {showTabs && (
            <nav aria-label="Sections" className="mx-auto hidden items-center gap-1 rounded-2xl bg-slate-100 p-1 sm:flex dark:bg-slate-900">
              {tabs.map(({ id, label, icon: Icon }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={route === id ? 'page' : undefined}
                  className={cx(
                    'flex min-h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors duration-200',
                    route === id
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </a>
              ))}
            </nav>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <ThemeButton />
            {account && <Account />}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-6 outline-none sm:px-6 sm:py-10">
        {children}
      </main>

      {/* Mobile bottom tab bar (evaluator page, admins only: a single tab needs no bar) */}
      {showTabs && (
        <nav
          aria-label="Sections"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 backdrop-blur-xl sm:hidden dark:border-slate-800 dark:bg-slate-950/90"
        >
          <div className="mx-auto flex max-w-md">
            {tabs.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={route === id ? 'page' : undefined}
                className={cx(
                  'flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors duration-200',
                  route === id ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400',
                )}
              >
                <span className={cx('grid h-7 w-14 place-items-center rounded-full transition-colors duration-200', route === id && 'bg-indigo-100 dark:bg-indigo-950')}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {label}
              </a>
            ))}
          </div>
        </nav>
      )}

      <Toaster />
    </div>
  )
}
