import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw, ShieldAlert, Trash2, UserPlus, Users } from 'lucide-react'
import { createEvaluator, deleteEvaluator, listEvaluators } from '../api.js'
import { generatePassword } from '../passwords.js'
import { isPlaceholderEmail } from '../authErrors.js'
import { addDays, dayLabel, isoDay } from '../scoring.js'
import { swal } from '../swal.js'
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

function signedIn(iso) {
  if (!iso) return 'never signed in'
  const d = isoDay(new Date(iso))
  if (d === isoDay()) return 'signed in today'
  if (d === addDays(isoDay(), -1)) return 'signed in yesterday'
  return `signed in ${dayLabel(d, { month: 'short', day: 'numeric' })}`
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

  const [listFailed, setListFailed] = useState(false)
  const refreshPeople = useCallback(
    () => listEvaluators().then((p) => (setListFailed(false), setPeople(p))).catch(() => (setListFailed(true), setPeople((p) => p ?? []))),
    [],
  )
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

  async function askDelete(p) {
    const label = p.name || p.email
    const n = p.scores
    const res = await swal.fire({
      icon: 'danger',
      title: `Delete ${label}?`,
      text:
        `${label} (${p.email}) will be removed and can no longer sign in.` +
        (n > 0 ? ` Their ${n} saved score${n === 1 ? '' : 's'} will be deleted too, which changes the leaderboard.` : '') +
        ' This cannot be undone.',
      confirmText: 'Yes, delete',
      cancelText: 'Keep',
      confirmPhrase: n > 0 ? label : '', // deleting scores is serious: make them type the name
      preConfirm: () => deleteEvaluator(p.id, { deleteScores: n > 0 }),
    })
    if (res.confirmed) swal.success({ title: 'Account deleted', text: `${label} can no longer sign in.` })
    refreshPeople() // either way, so a count that was out of date is corrected
  }

  async function copy(text, what) {
    const done = await copyText(text)
    toast(done ? 'ok' : 'error', done ? `${what} copied.` : 'Could not copy. Select the text and copy it by hand.')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" subtitle="Create and delete evaluator (supervisor) accounts. Only you can do this." />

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
          {emailOk && isPlaceholderEmail(email) && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 sm:col-span-2 dark:bg-amber-950/50 dark:text-amber-200">
              <strong>{email.trim().split('@')[1]}</strong> is a placeholder domain. The account will work, but this person will not be able to
              reset a forgotten password by email. Use a real address if you can.
            </p>
          )}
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
        <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-indigo-500" aria-hidden="true" /> Accounts</h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Deleting an evaluator removes their login. Administrators and your own account cannot be deleted here.</p>
        {people === null ? (
          <div className="skeleton mt-4 h-20" aria-hidden="true" />
        ) : listFailed ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            Could not load the accounts. If the app was just updated, run the latest <code>supabase/schema.sql</code> in Supabase, then reload.
          </p>
        ) : people.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No accounts yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <Avatar name={p.name || p.email} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                    <span className="truncate">{p.name || p.email}</span>
                    {p.isMe && <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">you</span>}
                    {p.role === 'admin' && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">admin</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {p.email} · {p.scores} {p.scores === 1 ? 'score' : 'scores'} · {signedIn(p.lastSignIn)}
                  </p>
                </div>
                {p.role === 'supervisor' && !p.isMe && (
                  <button
                    type="button"
                    onClick={() => askDelete(p)}
                    aria-label={`Delete ${p.name || p.email}`}
                    className="grid size-10 shrink-0 place-items-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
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
