import { useEffect, useState } from 'react'
import { Clock, Eye, EyeOff, KeyRound, Lock, LogIn, Mail } from 'lucide-react'
import { sendPasswordReset, signIn, updatePassword } from '../auth.js'
import { useAuth } from '../hooks.js'
import { IDLE_SHORT_MS } from '../session.js'
import Logo from '../Logo.jsx'
import { Notice, cx } from '../ui.jsx'

// Frosted sign-in card (sky backdrop comes from AuthLayout).
const field =
  'w-full min-h-12 rounded-xl border-0 bg-slate-100/80 py-3 pl-11 text-[15px] text-slate-900 placeholder:text-slate-500 ring-0 transition focus:bg-white focus:ring-2 focus:ring-slate-900/70 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-800 dark:focus:ring-sky-400 dark:focus:shadow-[0_0_24px_rgb(56_189_248/0.25)]'
const darkButton =
  'auth-sheen flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sky-500 to-indigo-600 text-[15px] font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:from-sky-400 hover:to-indigo-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:shadow-indigo-900/40'

const STAGES = ['Checking your credentials…', 'Securing your session…', 'Loading your dashboard…']

/**
 * Full-card state shown from the moment credentials are sent: a loading animation until the dashboard replaces the sign-in
 * screen, or, when the sign-in is refused, an animated error with a "Try again" button.
 */
function SigningIn({ error, onRetry }) {
  const [stage, setStage] = useState(0)
  useEffect(() => {
    if (error) return
    const t = setInterval(() => setStage((n) => Math.min(n + 1, STAGES.length - 1)), 1300)
    return () => clearInterval(t)
  }, [error])
  return (
    <div role={error ? 'alert' : 'status'} aria-live="polite" className="auth-loading absolute inset-0 z-10 grid place-items-center rounded-[28px] bg-white/95 px-6 text-center backdrop-blur-md dark:bg-[#0a0b1d]/95">
      {error ? (
        <div key="error" className="auth-err">
          <div className="relative mx-auto grid size-28 place-items-center">
            <span className="auth-err-burst absolute inset-3 rounded-full bg-rose-500/40" />
            <span className="auth-err-burst late absolute inset-3 rounded-full bg-rose-500/30" />
            <span className="auth-err-disc relative grid size-20 place-items-center rounded-full bg-rose-100 text-rose-600 ring-4 ring-rose-500/20 dark:bg-rose-500/20 dark:text-rose-400">
              <svg viewBox="0 0 52 52" className="size-10">
                <path className="swal-draw" pathLength="1" d="M16 16l20 20" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
                <path className="swal-draw second" pathLength="1" d="M36 16L16 36" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
              </svg>
            </span>
          </div>
          <p className="auth-stage mt-6 text-lg font-extrabold text-slate-900 dark:text-white">Sign-in failed</p>
          <p className="auth-stage mx-auto mt-1.5 max-w-[15rem] text-sm text-slate-600 dark:text-slate-300" style={{ animationDelay: '0.1s' }}>{error}</p>
          <button type="button" onClick={onRetry} autoFocus className="auth-stage auth-sheen mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-b from-sky-500 to-indigo-600 px-7 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:-translate-y-0.5" style={{ animationDelay: '0.2s' }}>
            Try again
          </button>
        </div>
      ) : (
        <div>
          <div className="relative mx-auto grid size-28 place-items-center">
            <span className="auth-spinner absolute inset-0 rounded-full" />
            <span className="auth-spinner rev absolute inset-3 rounded-full" />
            <span className="auth-halo absolute inset-6 rounded-full bg-indigo-500/30 blur-xl" />
            <Logo className="auth-logo relative size-12 drop-shadow-lg" />
          </div>
          <p key={stage} className="auth-stage mt-6 text-[15px] font-bold text-slate-900 dark:text-white">{STAGES[stage]}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">This only takes a moment</p>
          <div className="mx-auto mt-5 h-1 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" aria-hidden="true">
            <div className="auth-progress h-full w-1/3 rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500" />
          </div>
        </div>
      )}
    </div>
  )
}

function Card({ icon: Icon, title, subtitle, overlay = null, children }) {
  return (
    // The outer layer is the travelling light on the border (dark mode only); the section is the frosted card.
    <div className="auth-border auth-glow w-full max-w-sm animate-pop rounded-[29px] p-px">
      <section className="auth-in relative overflow-hidden rounded-[28px] border border-white/70 bg-gradient-to-b from-indigo-50/95 via-white/90 to-white/95 p-7 shadow-2xl shadow-indigo-900/10 backdrop-blur-xl sm:p-8 dark:border-transparent dark:from-[#12142e]/95 dark:via-[#0d0f26]/95 dark:to-[#0a0b1d]/95">
        <span className="auth-icon relative mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/40">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-center text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        <p className="mx-auto mt-1.5 max-w-[16rem] text-center text-sm leading-snug text-slate-600 dark:text-slate-300">{subtitle}</p>
        {children}
        {overlay}
      </section>
    </div>
  )
}

function Input({ icon: Icon, label, className, ...rest }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      <input aria-label={label} className={cx(field, className)} {...rest} />
    </label>
  )
}

export function Login() {
  const { reason } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [signingIn, setSigningIn] = useState(false) // the loading screen over the card
  const [failure, setFailure] = useState(null) // text of a refused sign-in, shown in that same screen
  const [msg, setMsg] = useState(null) // { kind: 'error' | 'ok', text }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setSigningIn(true)
    setFailure(null)
    setMsg(null)
    const started = Date.now()
    try {
      await signIn(email, password, remember)
      // Success: keep the loading screen up; this component is replaced by the dashboard in a moment.
      // (If that never happens, do not leave the person stuck behind it.)
      setTimeout(() => (setSigningIn(false), setBusy(false)), 15000)
    } catch (err) {
      // Show the loading screen for at least a moment, so a quick "wrong password" does not flash.
      await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))))
      setFailure(err.message) // the loading screen turns into an error screen
      setBusy(false)
    }
  }

  function retry() {
    setSigningIn(false)
    setFailure(null)
    setPassword('')
    setTimeout(() => document.querySelector('input[type=password]')?.focus(), 50)
  }

  async function reset() {
    if (!email.trim()) return setMsg({ kind: 'error', text: 'Enter your email first, then choose “Forgot password?”.' })
    setBusy(true)
    try {
      await sendPasswordReset(email)
      setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way.' })
    } catch (err) {
      setMsg({ kind: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card icon={LogIn} title="Sign in with email" subtitle="Use the account your administrator created for you." overlay={signingIn ? <SigningIn error={failure} onRetry={retry} /> : null}>
      <form onSubmit={submit} className="mt-6 space-y-3">
        {reason === 'partial' && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            You were signed out on this device, but we could not reach the server to sign out your other devices. Try again when you are online.
          </p>
        )}
        {reason === 'idle' && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            You were signed out after {IDLE_SHORT_MS / 60000} minutes of inactivity. Please sign in again.
          </p>
        )}

        <Input icon={Mail} label="Email" type="email" inputMode="email" autoComplete="username" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />

        <span className="relative block">
          <Input icon={Lock} label="Password" className="pr-12" type={show ? 'text' : 'password'} autoComplete="current-password" required minLength={8} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </span>

        <div className="flex items-center justify-between gap-3">
          <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 rounded accent-slate-900 dark:accent-sky-400" />
            Keep me signed in
          </label>
          <button type="button" onClick={reset} disabled={busy} className="min-h-10 rounded-lg text-sm font-medium text-slate-900 hover:underline disabled:opacity-50 dark:text-white">
            Forgot password?
          </button>
        </div>

        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

        <button className={darkButton} disabled={busy}>
          {busy ? 'Please wait…' : 'Sign in'}
        </button>

        <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
          {remember
            ? 'You will stay signed in on this device for up to 7 days of inactivity.'
            : 'You will be signed out when you close the tab or after 30 minutes of inactivity.'}
        </p>
      </form>
    </Card>
  )
}

export function NewPassword() {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (password.length < 10) return setErr('Use at least 10 characters.')
    setBusy(true)
    setErr(null)
    try {
      await updatePassword(password)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card icon={KeyRound} title="Choose a new password" subtitle="Pick something at least 10 characters long.">
      <form onSubmit={submit} className="mt-6 space-y-3">
        <span className="relative block">
          <Input icon={Lock} label="New password" className="pr-12" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={10} placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </span>
        {err && <Notice>{err}</Notice>}
        <button className={darkButton} disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </Card>
  )
}
