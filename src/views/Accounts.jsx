import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw, ShieldAlert, UserPlus, Users } from 'lucide-react'
import { createEvaluator, ratingProgress } from '../api.js'
import { generatePassword } from '../passwords.js'
import { isoDay } from '../scoring.js'
import { toast } from '../toast.js'
import { Avatar, Button, Card, EmptyState, Field, Notice, PageHeader, cx, inputCls } from '../ui.jsx'
import Gate from './Gate.jsx'

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function CreateForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState(() => generatePassword())
  const [show, setShow] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [created, setCreated] = useState(null) // { name, email, password }
  const [people, setPeople] = useState(null)

  const refreshPeople = useCallback(() => ratingProgress(isoDay()).then((p) => setPeople(p.map((x) => x.name))).catch(() => setPeople([])), [])
  useEffect(() => { refreshPeople() }, [refreshPeople])

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const ready = emailOk && password.length >= 10

  async function submit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await createEvaluator({ email: email.trim(), password, fullName: name })
      setCreated({ name: name.trim(), email: email.trim().toLowerCase(), password })
      setName('')
      setEmail('')
      setPassword(generatePassword())
      refreshPeople()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function copy(text, what) {
    const done = await copyText(text)
    toast(done ? 'ok' : 'error', done ? `${what} copied.` : 'Could not copy. Select the text and copy it by hand.')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" subtitle="Create a new evaluator (supervisor) account. Only you can do this." />

      {created && (
        <Card className="border-l-4 border-emerald-500 p-5 sm:p-6">
          <p className="flex items-center gap-2 text-lg font-bold text-emerald-700 dark:text-emerald-400">
            <Check className="size-5" aria-hidden="true" /> Account created{created.name ? ` for ${created.name}` : ''}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Give these to them privately (not in a group chat). They can sign in right away and will be reminded to change the password.
            <strong> This password is not shown again.</strong>
          </p>
          <dl className="mt-4 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:bg-slate-800/60">
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt>
              <dd className="mt-0.5 truncate font-mono font-semibold">{created.email}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Temporary password</dt>
              <dd className="mt-0.5 break-all font-mono font-semibold">{created.password}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => copy(`Email: ${created.email}\nTemporary password: ${created.password}`, 'Sign-in details')}>
              <Copy className="size-4" aria-hidden="true" /> Copy both
            </Button>
            <Button variant="ghost" onClick={() => setCreated(null)}>Done</Button>
          </div>
        </Card>
      )}

      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
            <UserPlus className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold">New evaluator</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">They sign in with this email and the temporary password.</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Full name (optional)">
            <input className={inputCls} type="text" maxLength={80} autoComplete="off" placeholder="e.g. Mr. Reyes" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email address">
            <span className="relative block">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input className={cx(inputCls, 'pl-10')} type="email" inputMode="email" required autoComplete="off" placeholder="name@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
            </span>
          </Field>
          <Field label="Temporary password" hint="At least 10 characters. A strong one is generated for you." className="sm:col-span-2">
            <span className="flex gap-2">
              <span className="relative block flex-1">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  className={cx(inputCls, 'pl-10 pr-12 font-mono')}
                  type={show ? 'text' : 'password'}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  aria-pressed={show}
                  className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
              <Button type="button" variant="secondary" onClick={() => setPassword(generatePassword())} aria-label="Generate a new password">
                <RefreshCw className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Generate</span>
              </Button>
            </span>
          </Field>

          {error && <div className="sm:col-span-2"><Notice>{error}</Notice></div>}
          <div className="sm:col-span-2">
            <Button size="lg" disabled={!ready} loading={busy} className="w-full sm:w-auto">
              <KeyRound className="size-4" aria-hidden="true" />
              {busy ? 'Creating…' : 'Create account'}
            </Button>
          </div>
        </form>

        <p className="mt-4 flex gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          New accounts are always evaluators (never administrators). No email is sent, so share the password in person or by a private message.
        </p>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-indigo-500" aria-hidden="true" /> Current evaluators</h2>
        {people === null ? (
          <div className="skeleton mt-3 h-10" />
        ) : people.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No evaluator accounts yet.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {people.map((n, i) => (
              <li key={`${n}-${i}`} className="flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-1 pr-3 text-sm font-medium dark:bg-slate-800">
                <Avatar name={n} size="sm" />
                {n}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default function Accounts() {
  return (
    <Gate>
      {(profile) =>
        profile.can_create_evaluators ? (
          <CreateForm />
        ) : (
          <EmptyState icon={Lock} title="Not available">
            Only the designated account can create evaluator accounts. Ask them if someone new needs access.
          </EmptyState>
        )
      }
    </Gate>
  )
}
