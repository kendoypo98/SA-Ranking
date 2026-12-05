import { useState } from 'react'
import { Clock, Eye, EyeOff, KeyRound, Lock, LogIn, Mail } from 'lucide-react'
import { sendPasswordReset, signIn, updatePassword } from '../auth.js'
import { useAuth } from '../hooks.js'
import { IDLE_SHORT_MS } from '../session.js'
import { Notice, cx } from '../ui.jsx'

// Frosted sign-in card (sky backdrop comes from AuthLayout).
const field =
  'w-full min-h-12 rounded-xl border-0 bg-slate-100/80 py-3 pl-11 text-[15px] text-slate-900 placeholder:text-slate-500 ring-0 transition focus:bg-white focus:ring-2 focus:ring-slate-900/70 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-800 dark:focus:ring-sky-400'
const darkButton =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-slate-700 to-slate-950 text-[15px] font-semibold text-white shadow-lg shadow-slate-900/25 transition hover:from-slate-600 hover:to-slate-900 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:from-sky-500 dark:to-indigo-600 dark:shadow-indigo-900/40'

function Card({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="w-full max-w-sm animate-pop rounded-[28px] border border-white/70 bg-gradient-to-b from-cyan-100/90 via-white/80 to-white/90 p-7 shadow-2xl shadow-sky-900/10 backdrop-blur-xl sm:p-8 dark:border-white/10 dark:from-slate-800/80 dark:via-slate-900/80 dark:to-slate-900/90">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white text-slate-800 shadow-lg shadow-sky-900/10 dark:bg-slate-700 dark:text-white">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-center text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h1>
      <p className="mx-auto mt-1.5 max-w-[16rem] text-center text-sm leading-snug text-slate-600 dark:text-slate-300">{subtitle}</p>
      {children}
    </section>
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
  const [msg, setMsg] = useState(null) // { kind: 'error' | 'ok', text }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      await signIn(email, password, remember)
    } catch (err) {
      setMsg({ kind: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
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
    <Card icon={LogIn} title="Sign in with email" subtitle="Use the account your administrator created for you.">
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
