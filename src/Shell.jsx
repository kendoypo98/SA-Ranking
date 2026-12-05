import { useState } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { confirmSignOut } from './offline.js'
import { currentTheme, toggleTheme } from './theme.js'
import { useAuth } from './hooks.js'
import Logo from './Logo.jsx'
import { NotificationBell } from './ActivityFeed.jsx'
import { HistoryHost } from './HistoryDialog.jsx'
import { SwalHost } from './Swal.jsx'
import { Avatar, Toaster, cx } from './ui.jsx'

export const SITE_NAME = 'Student Assistant Evaluation'

export function ThemeButton({ onDark = false }) {
  const [theme, setTheme] = useState(currentTheme)
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button
      type="button"
      onClick={() => setTheme(toggleTheme())}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cx(
        'grid size-10 place-items-center rounded-full transition-colors',
        onDark ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10',
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

function Account() {
  const auth = useAuth()
  if (!auth.session) return null
  const who = auth.profile?.full_name || auth.session.user.email || ''
  const email = auth.session.user.email || ''
  return (
    <>
      <NotificationBell />
      <span className="hidden items-center gap-2.5 rounded-full bg-white/10 py-1 pl-1 pr-4 lg:flex">
        <Avatar name={who} size="sm" className="size-9" />
        <span className="min-w-0 leading-tight">
          <span className="block max-w-36 truncate text-sm font-semibold text-white">{who}</span>
          <span className="block max-w-36 truncate text-[11px] text-white/60">{email}</span>
        </span>
      </span>
      <button
        type="button"
        onClick={confirmSignOut}
        aria-label="Sign out"
        className="flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Sign out</span>
      </button>
    </>
  )
}

/**
 * Page chrome shared by both pages: a black top bar (brand, centered nav, account) over a big rounded
 * light "sheet" that holds the content. `tabs` is empty on the public leaderboard (no navigation at all).
 */
export default function Shell({ tabs = [], route, account = false, banner = null, children }) {
  const showTabs = tabs.length > 1
  return (
    <div className={cx('min-h-dvh bg-black', showTabs && 'pb-20 sm:pb-0')}>
      <a
        href="#main"
        onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-black"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 bg-black text-white">
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center gap-3 px-4 sm:px-8">
          <span className="flex min-w-0 items-center gap-2.5">
            <Logo className="size-9 shrink-0" />
            <span className="text-[15px] font-extrabold leading-tight tracking-tight sm:text-lg">{SITE_NAME}</span>
          </span>

          {showTabs && (
            <nav aria-label="Sections" className="mx-auto hidden items-center gap-1 sm:flex">
              {tabs.map(({ id, label, icon: Icon }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={route === id ? 'page' : undefined}
                  className={cx(
                    'flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-200',
                    route === id ? 'bg-white/15 text-white ring-1 ring-white/25' : 'text-white/55 hover:text-white',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="hidden md:inline">{label}</span>
                  <span className="sr-only md:hidden">{label}</span>
                </a>
              ))}
            </nav>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <ThemeButton onDark />
            {account && <Account />}
          </div>
        </div>
        {/* status strip (offline / syncing): part of the header, so it is always at the very top and never covers content */}
        {banner}
      </header>

      {/* the light sheet, with its big rounded top edge tucked under the black bar */}
      <div className="min-h-[calc(100dvh-72px)] rounded-t-[36px] bg-[#f3f2f0] dark:bg-[#121214]">
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1400px] px-4 pb-24 pt-7 outline-none sm:px-8 sm:pt-10">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      {showTabs && (
        <nav aria-label="Sections" className="pb-safe fixed inset-x-0 bottom-0 z-30 bg-black/95 text-white backdrop-blur-xl sm:hidden">
          <div className="mx-auto flex max-w-md">
            {tabs.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={route === id ? 'page' : undefined}
                className={cx(
                  'flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-200',
                  route === id ? 'text-white' : 'text-white/50',
                )}
              >
                <span className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors duration-200', route === id && 'bg-white/20')}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {label}
              </a>
            ))}
          </div>
        </nav>
      )}

      {account && <HistoryHost />}
      <SwalHost />
      <Toaster />
    </div>
  )
}
