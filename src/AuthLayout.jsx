import { Trophy } from 'lucide-react'
import { SITE_NAME, ThemeButton } from './Shell.jsx'
import { Toaster } from './ui.jsx'

/**
 * Full-screen backdrop for the sign-in screens: a soft sky with drifting clouds and faint orbit rings.
 * Pure CSS (no images), so the strict content-security-policy needs no changes.
 */
export default function AuthLayout({ children }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-gradient-to-b from-sky-400 via-sky-200 to-white dark:from-slate-950 dark:via-indigo-950 dark:to-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {/* orbit rings */}
        <div className="absolute left-1/2 top-[48%] size-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/50 dark:border-white/10" />
        <div className="absolute left-1/2 top-[48%] size-[980px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35 dark:border-white/5" />
        {/* clouds */}
        <div className="absolute -left-24 bottom-24 h-56 w-[28rem] rounded-full bg-white/80 blur-3xl dark:bg-indigo-300/10" />
        <div className="absolute -right-20 bottom-40 h-64 w-[30rem] rounded-full bg-white/70 blur-3xl dark:bg-sky-300/10" />
        <div className="absolute inset-x-0 -bottom-16 h-64 bg-white/90 blur-2xl dark:bg-slate-900/90" />
        <div className="absolute bottom-6 left-1/4 h-40 w-96 rounded-full bg-white blur-3xl dark:bg-indigo-200/10" />
        <div className="absolute right-1/4 top-24 h-28 w-80 rounded-full bg-white/50 blur-3xl dark:bg-sky-200/5" />
      </div>

      <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-10">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-900 text-white shadow-md dark:bg-white dark:text-slate-900">
            <Trophy className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">{SITE_NAME}</span>
        </span>
        <ThemeButton />
      </header>

      <main id="main" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 pb-16 pt-2 outline-none">
        {children}
      </main>
      <Toaster />
    </div>
  )
}
