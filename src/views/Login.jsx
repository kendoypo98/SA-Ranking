import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Star, Trophy } from 'lucide-react'
import { sendPasswordReset, signIn, updatePassword } from '../auth.js'
import { Button, Card, Field, Notice, inputCls, cx } from '../ui.jsx'

function Shell({ title, subtitle, children }) {
  return (
    <Card className="mx-auto grid max-w-3xl overflow-hidden md:grid-cols-5">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-7 text-white md:col-span-2 md:flex">
        <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-white/10" />
        <span className="relative grid size-11 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25">
          <Trophy className="size-5" aria-hidden="true" />
        </span>
        <div className="relative">
          <p className="text-xl font-extrabold leading-snug">Recognize great work, fairly.</p>
          <ul className="mt-5 space-y-3 text-sm text-indigo-100">
            <li className="flex gap-2.5"><Star className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Rate six criteria with simple 1–5 stars</li>
            <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Only you see your own ratings</li>
          </ul>
        </div>
      </div>
      <div className="p-6 sm:p-8 md:col-span-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
        {children}
      </div>
    </Card>
  )
}

function IconInput({ icon: Icon, className, ...rest }) {
  return (
    <span className="relative block">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input className={cx(inputCls, 'pl-10', className)} {...rest} />
    </span>
  )
}

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { kind: 'error' | 'ok', text }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      await signIn(email, password)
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
    } finally {
      setBusy(false)
      setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way.' })
    }
  }

  return (
    <Shell title="Supervisor sign in" subtitle="Use the account your administrator created for you.">
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Email">
          <IconInput icon={Mail} type="email" inputMode="email" autoComplete="username" required placeholder="you@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>

        <Field label="Password">
          <span className="relative block">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className={cx(inputCls, 'pl-10 pr-12')}
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
              className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </span>
        </Field>

        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

        <Button className="w-full" size="lg" loading={busy}>
          {busy ? 'Please wait…' : 'Sign in'}
        </Button>
        <button
          type="button"
          onClick={reset}
          disabled={busy}
          className="mx-auto block min-h-11 rounded-lg px-3 text-sm font-semibold text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
        >
          Forgot password?
        </button>
      </form>
    </Shell>
  )
}

export function NewPassword() {
  const [password, setPassword] = useState('')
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
    <Shell title="Choose a new password" subtitle="Pick something at least 10 characters long.">
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="New password">
          <IconInput icon={KeyRound} type="password" autoComplete="new-password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {err && <Notice>{err}</Notice>}
        <Button className="w-full" size="lg" loading={busy}>{busy ? 'Saving…' : 'Save password'}</Button>
      </form>
    </Shell>
  )
}
