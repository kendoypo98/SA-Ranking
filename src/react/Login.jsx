import { useState } from 'react'
import { signIn, sendPasswordReset, updatePassword } from '../auth.js'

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
    if (!email.trim()) return setMsg({ kind: 'error', text: 'Enter your email first, then tap “Forgot password”.' })
    setBusy(true)
    try {
      await sendPasswordReset(email)
    } finally {
      setBusy(false)
      setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way.' })
    }
  }

  return (
    <form className="card auth" onSubmit={submit} noValidate={false}>
      <h2>Supervisor sign in</h2>
      <p className="muted">Use the account your administrator created for you.</p>

      <label className="field">
        <span>Email</span>
        <input type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>

      <label className="field">
        <span>Password</span>
        <div className="pw">
          <input
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="button" className="btn ghost small" onClick={() => setShow((s) => !s)} aria-pressed={show}>
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>

      {msg && (
        <p className={`notice ${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      <button className="btn primary block" disabled={busy}>
        {busy ? 'Please wait…' : 'Sign in'}
      </button>
      <button type="button" className="btn link" onClick={reset} disabled={busy}>
        Forgot password?
      </button>
    </form>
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
    <form className="card auth" onSubmit={submit}>
      <h2>Choose a new password</h2>
      <label className="field">
        <span>New password (10+ characters)</span>
        <input type="password" autoComplete="new-password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {err && <p className="notice error" role="alert">{err}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    </form>
  )
}
