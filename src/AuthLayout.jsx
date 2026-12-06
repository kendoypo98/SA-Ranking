import Logo from './Logo.jsx'
import { SITE_NAME, ThemeButton } from './Shell.jsx'
import { Toaster } from './ui.jsx'

// Fixed star field (a tiny seeded generator, so the sky is the same on every visit).
const STARS = (() => {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 44 }, () => ({ x: rnd() * 100, y: rnd() * 100, size: 1 + rnd() * 2.2, delay: rnd() * 4, dur: 2.4 + rnd() * 3 }))
})()
// Tiny glowing particles that drift upward (like embers / data points).
const PARTICLES = [
  { x: 6, size: 5, delay: 0, dur: 17, tone: 'bg-sky-400 shadow-[0_0_12px_3px_rgb(125_211_252/0.6)]' },
  { x: 17, size: 3, delay: 5, dur: 21, tone: 'bg-violet-400 shadow-[0_0_10px_3px_rgb(196_181_253/0.6)]' },
  { x: 31, size: 4, delay: 9, dur: 18, tone: 'bg-indigo-400 shadow-[0_0_12px_3px_rgb(165_180_252/0.6)]' },
  { x: 48, size: 3, delay: 2, dur: 23, tone: 'bg-indigo-300 shadow-[0_0_10px_3px_rgb(165_180_252/0.5)] dark:bg-white' },
  { x: 63, size: 5, delay: 7, dur: 19, tone: 'bg-fuchsia-400 shadow-[0_0_12px_3px_rgb(240_171_252/0.55)]' },
  { x: 78, size: 3, delay: 12, dur: 22, tone: 'bg-sky-300 shadow-[0_0_10px_3px_rgb(186_230_253/0.55)]' },
  { x: 90, size: 4, delay: 3, dur: 20, tone: 'bg-emerald-400 shadow-[0_0_12px_3px_rgb(110_231_183/0.5)]' },
]

const glass = 'auth-float absolute hidden rounded-2xl border border-white/80 bg-white/60 p-4 shadow-xl shadow-indigo-900/10 backdrop-blur-md dark:border-white/10 dark:bg-white/[0.04] dark:shadow-2xl dark:shadow-black/30'

/** Frosted dashboard widgets floating beside the card (wide screens): a score ring, a trend line, a rank pill, bars. */
function Widgets() {
  return (
    <>
      <div className={`${glass} lg:block left-[7%] top-[24%] w-44`}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-white/45">Average score</p>
        <div className="mt-2 flex items-center gap-3">
          <svg viewBox="0 0 44 44" className="size-14 -rotate-90">
            <circle cx="22" cy="22" r="18" fill="none" strokeWidth="4" className="stroke-slate-900/10 dark:stroke-white/10" />
            <circle cx="22" cy="22" r="18" fill="none" stroke="url(#authRing)" strokeWidth="4" strokeLinecap="round" pathLength="100" className="auth-ring-draw" />
            <defs>
              <linearGradient id="authRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#38bdf8" />
                <stop offset="1" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
          </svg>
          <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">92<span className="text-sm text-slate-500 dark:text-white/50">%</span></span>
        </div>
      </div>

      <div className={`${glass} lg:block left-[11%] top-[58%] w-52`} style={{ animationDelay: '-2.5s' }}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-white/45">Daily trend</p>
        <svg viewBox="0 0 120 40" className="mt-2 h-12 w-full overflow-visible">
          <defs>
            <linearGradient id="authLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#818cf8" />
              <stop offset="1" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <path d="M0 32 L18 26 L36 29 L54 17 L72 20 L90 8 L120 4" fill="none" stroke="url(#authLine)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pathLength="100" className="auth-line-draw" />
          <circle cx="120" cy="4" r="3" fill="#34d399" className="auth-dot-pulse" />
        </svg>
      </div>

      <div className={`${glass} right-[8%] top-[22%] items-center gap-3 lg:flex`} style={{ animationDelay: '-4s' }}>
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/40">#1</span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-white/45">Leaderboard</p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">Top performer</p>
        </div>
      </div>

      <div className={`${glass} lg:block right-[10%] top-[52%] w-48`} style={{ animationDelay: '-1.5s' }}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-white/45">This week</p>
        <div className="mt-3 flex h-14 items-end gap-1.5">
          {[38, 62, 48, 80, 66, 92, 74].map((h, i) => (
            <span key={i} className="auth-bar flex-1 rounded-t bg-gradient-to-t from-sky-500/70 to-violet-400/90" style={{ height: `${h}%`, animationDelay: `${0.6 + i * 0.12}s` }} />
          ))}
        </div>
      </div>
    </>
  )
}

/** The animated scene (a night sky in dark mode, a bright pastel daylight version in light mode): aurora, panning grid, rotating rings with orbiting dots, twinkling stars, rising badges, a shooting star. */
function Scene() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="auth-aurora a absolute -left-40 -top-40 size-[640px] rounded-full bg-violet-300/60 blur-[110px] dark:bg-violet-600/35" />
      <div className="auth-aurora b absolute -right-48 top-1/4 size-[600px] rounded-full bg-sky-300/60 blur-[120px] dark:bg-sky-500/30" />
      <div className="auth-aurora c absolute -bottom-52 left-1/4 size-[680px] rounded-full bg-fuchsia-200/70 blur-[130px] dark:bg-fuchsia-600/25" />
      <div className="auth-grid absolute inset-0" />

      {/* orbit rings, each with a dot travelling around it */}
      <div className="auth-ring absolute left-1/2 top-[48%] size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900/10 dark:border-white/10">
        <span className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-sky-300 shadow-[0_0_18px_6px_rgb(125_211_252/0.55)]" />
      </div>
      <div className="auth-ring rev absolute left-1/2 top-[48%] size-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900/[0.07] dark:border-white/[0.06]">
        <span className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-violet-300 shadow-[0_0_18px_6px_rgb(196_181_253/0.5)]" />
        <span className="absolute left-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-amber-200 shadow-[0_0_14px_5px_rgb(253_230_138/0.45)]" />
      </div>

      {STARS.map((st, i) => (
        <span key={i} className="auth-star absolute rounded-full bg-indigo-400/70 dark:bg-white" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.size, height: st.size, animationDelay: `${st.delay}s`, animationDuration: `${st.dur}s` }} />
      ))}

      {PARTICLES.map(({ x, size, delay, dur, tone }, k) => (
        <span key={k} className={`auth-rise absolute -bottom-6 rounded-full ${tone}`} style={{ left: `${x}%`, width: size, height: size, animationDelay: `${delay}s`, animationDuration: `${dur}s` }} />
      ))}

      <Widgets />

      <span className="auth-shoot absolute right-[18%] hidden dark:block top-[10%] h-px w-28 bg-gradient-to-l from-transparent via-white to-white" />
      <span className="auth-shoot absolute right-[55%] hidden dark:block top-[26%] h-px w-20 bg-gradient-to-l from-transparent via-sky-200 to-white" style={{ animationDelay: '3.6s' }} />
    </div>
  )
}

/**
 * Full-screen backdrop for the sign-in screens: animated aurora, grid, orbit rings, particles and floating glass widgets
 * (night in dark mode, pastel daylight in light mode). Pure CSS/SVG (no images), so the strict content-security-policy needs no changes.
 */
export default function AuthLayout({ children }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-gradient-to-b from-[#f4f6ff] via-[#eaf0ff] to-[#f7f9ff] dark:from-[#05060f] dark:via-[#0b0d24] dark:to-[#05060f]">
      <Scene />

      <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-10">
        <span className="flex min-w-0 items-center gap-2.5">
          <Logo className="size-9 shrink-0 drop-shadow-md" />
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
