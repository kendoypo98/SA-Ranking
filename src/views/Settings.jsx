import { useEffect, useState } from 'react'
import { AtSign, Check, Clock, Eye, EyeOff, KeyRound, Lock, LogOut, Mail, MonitorSmartphone, ShieldCheck, UserRound } from 'lucide-react'
import { changeEmail, changeName, changePassword, signOut, signOutEverywhere } from '../auth.js'
import { describeLimit } from '../session.js'
import { isPlaceholderEmail } from '../authErrors.js'
import { useAuth } from '../hooks.js'
import { toast } from '../toast.js'
import { swal } from '../swal.js'
import { Avatar, Button, Card, Field, Notice, PageHeader, cx, inputCls } from '../ui.jsx'
import Gate from './Gate.jsx'

const MIN = 10

function PasswordField({ label, value, onChange, autoComplete, hint }) {
  const [show, setShow] = useState(false)
  return (
    <Field label={label} hint={hint}>
      <span className="relative block">
        <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          className={cx(inputCls, 'pl-10 pr-12')}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
          className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </Field>
  )
}

function Rule({ ok, children }) {
  return (
    <li className={cx('flex items-center gap-2 text-xs font-medium', ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400')}>
      <span className={cx('grid size-4 place-items-center rounded-full', ok ? 'bg-emerald-100 dark:bg-emerald-950' : 'bg-slate-100 dark:bg-slate-800')}>
        {ok && <Check className="size-3" aria-hidden="true" />}
      </span>
      {children}
    </li>
  )
}

function SectionTitle({ icon: Icon, title, children }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{children}</p>
      </div>
    </div>
  )
}

function ChangeName({ profile }) {
  const [name, setName] = useState(profile.full_name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const clean = name.trim().replace(/\s+/g, ' ')
  const changed = clean !== '' && clean !== profile.full_name

  async function submit(e) {
    e.preventDefault()
    if (!changed || busy) return
    setBusy(true)
    setError(null)
    try {
      await changeName(clean)
      toast('ok', 'Your username was updated.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle icon={UserRound} title="Username">Shown in the header and your greeting. You still sign in with your email.</SectionTitle>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Field label="Username" hint="Up to 80 characters. This is how you appear to other supervisors.">
          <input className={inputCls} type="text" maxLength={80} required autoComplete="nickname" placeholder="e.g. Mr. Reyes" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {error && <Notice>{error}</Notice>}
        <Button size="lg" disabled={!changed} loading={busy} className="w-full sm:w-auto">{busy ? 'Saving…' : 'Save username'}</Button>
      </form>
    </Card>
  )
}

function ChangeEmail({ email }) {
  const [next, setNext] = useState('')
  const [current, setCurrent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sentTo, setSentTo] = useState(null)
  const [cool, setCool] = useState(0) // seconds before another email may be requested
  useEffect(() => {
    if (cool <= 0) return
    const t = setTimeout(() => setCool((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cool])
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.trim()) && next.trim().toLowerCase() !== email.toLowerCase()
  const fromPlaceholder = isPlaceholderEmail(email) // cannot receive a confirmation link: the change is immediate
  const toPlaceholder = !fromPlaceholder && isPlaceholderEmail(next) // would be refused by Supabase

  async function submit(e) {
    e.preventDefault()
    if (!valid || !current || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await changeEmail(current, next)
      if (res.direct) {
        toast('ok', `Your sign-in email is now ${next.trim().toLowerCase()}.`)
      } else {
        setSentTo(next.trim())
        setCool(60) // each change sends emails; do not let it be spammed into the provider's limit
      }
      setNext('')
      setCurrent('')
    } catch (err) {
      setError(err.message)
      if (err.rateLimited) setCool(300) // limit reached: pause retries instead of making it worse
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle icon={AtSign} title="Email address">The address you sign in with.</SectionTitle>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Field label="Current email"><input className={cx(inputCls, 'opacity-70')} value={email} readOnly tabIndex={-1} /></Field>
        <Field label="New email address">
          <input className={inputCls} type="email" inputMode="email" autoComplete="email" required value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        {fromPlaceholder && (
          <p className="rounded-xl bg-sky-50 px-3.5 py-3 text-sm text-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
            <strong>{email}</strong> is a placeholder address that cannot receive email, so no confirmation link can be sent. Your change takes effect immediately.
            Use a real address if you want to be able to reset a forgotten password.
          </p>
        )}
        {toPlaceholder && (
          <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            Supabase will not send the confirmation to a placeholder address such as example.com. Enter a real email address.
          </p>
        )}
        <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" hint="We ask for it again to protect your account." />
        {sentTo && (
          <Notice kind="ok">
            We sent a confirmation link to {sentTo}. Your sign-in email changes only after you open it (check the old address too if asked).
          </Notice>
        )}
        {error && <Notice>{error}</Notice>}
        <Button size="lg" disabled={!valid || !current || cool > 0 || toPlaceholder} loading={busy} className="w-full sm:w-auto">
          {busy ? (fromPlaceholder ? 'Saving…' : 'Sending…') : cool > 0 ? `Try again in ${Math.floor(cool / 60)}:${String(cool % 60).padStart(2, '0')}` : fromPlaceholder ? 'Change email' : 'Send confirmation'}
        </Button>
      </form>
    </Card>
  )
}

function Sessions({ session }) {
  const [busy, setBusy] = useState(false)
  const since = session?.user.last_sign_in_at
    ? new Date(session.user.last_sign_in_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : null

  async function everywhere() {
    const yes = await swal.confirm({
      icon: 'warning',
      title: 'Sign out of all devices?',
      text: 'Everyone using your account, including this device, will be signed out and will need to sign in again.',
      confirmText: 'Sign out everywhere',
      cancelText: 'Cancel',
    })
    if (!yes) return
    setBusy(true)
    try {
      await signOutEverywhere()
    } catch {
      toast('error', 'Could not sign out of all devices. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle icon={MonitorSmartphone} title="Sessions">Where you are signed in.</SectionTitle>
      <div className="mt-5 space-y-4">
        <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
          <p className="flex items-center gap-2 font-semibold">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" /> This device · active now
          </p>
          {since && <p className="mt-1 text-slate-600 dark:text-slate-400">Signed in {since}</p>}
          <p className="mt-2 flex gap-2 text-slate-600 dark:text-slate-400">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {describeLimit()}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" onClick={() => signOut()}><LogOut className="size-4" aria-hidden="true" />Sign out</Button>
          <Button variant="secondary" loading={busy} onClick={everywhere}>Sign out of all devices</Button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Use “all devices” if you used a shared computer or think someone else has your password. Change your password first, then sign out everywhere.
        </p>
      </div>
    </Card>
  )
}

function ChangePassword() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const longEnough = next.length >= MIN
  const differs = next !== '' && next !== current
  const matches = next !== '' && next === again
  const ready = current !== '' && longEnough && differs && matches

  async function submit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await changePassword(current, next)
      toast('ok', 'Your password was changed.')
      setCurrent('')
      setNext('')
      setAgain('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-bold">Change password</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">You will stay signed in on this device.</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField label="New password" value={next} onChange={setNext} autoComplete="new-password" />
        <PasswordField label="Confirm new password" value={again} onChange={setAgain} autoComplete="new-password" />

        <ul className="space-y-1.5" aria-label="Password requirements">
          <Rule ok={longEnough}>At least {MIN} characters</Rule>
          <Rule ok={differs}>Different from your current password</Rule>
          <Rule ok={matches}>Both new passwords match</Rule>
        </ul>

        {error && <Notice>{error}</Notice>}
        <Button size="lg" disabled={!ready} loading={busy} className="w-full sm:w-auto">
          {busy ? 'Saving…' : 'Update password'}
        </Button>
      </form>
    </Card>
  )
}

export default function Settings() {
  const auth = useAuth()
  return (
    <Gate>
      {(profile) => {
        const email = auth.session?.user.email ?? ''
        const name = profile.full_name || email
        return (
          <div className="space-y-6">
            <PageHeader title="Settings" subtitle="Your username, email address, password and sessions." />
            <Card className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
              <Avatar name={name} size="lg" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex items-center gap-2 text-lg font-bold">
                  <UserRound className="size-4 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{name}</span>
                </p>
                <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                  <Mail className="size-4 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{email}</span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold capitalize text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                {profile.role}
              </span>
            </Card>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <section aria-labelledby="profile-h" className="space-y-6">
                <h2 id="profile-h" className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Profile</h2>
                <ChangeName key={profile.full_name} profile={profile} />
                <ChangeEmail email={email} />
              </section>
              <section aria-labelledby="security-h" className="space-y-6">
                <h2 id="security-h" className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Security</h2>
                <ChangePassword />
                <Sessions session={auth.session} />
              </section>
            </div>
          </div>
        )
      }}
    </Gate>
  )
}
