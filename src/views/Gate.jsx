import { UserX, Wrench } from 'lucide-react'
import { configured } from '../supabase.js'
import { useAuth } from '../hooks.js'
import { EmptyState } from '../ui.jsx'
import { Login, NewPassword } from './Login.jsx'

/** Shows setup / loading / sign-in states, and renders `children(profile)` once a profile is signed in. */
export default function Gate({ children }) {
  const auth = useAuth()

  if (!configured) {
    return (
      <EmptyState icon={Wrench} title="Setup needed">
        The database is not connected yet. Set <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">VITE_SUPABASE_URL</code> and{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">VITE_SUPABASE_ANON_KEY</code> (see README), then restart.
      </EmptyState>
    )
  }
  if (!auth.ready) return <div className="skeleton mx-auto h-80 max-w-3xl rounded-2xl" aria-label="Loading" role="status" />
  if (auth.recovery && auth.session) return <NewPassword />
  if (!auth.session) return <Login />
  if (!auth.profile) {
    return (
      <EmptyState icon={UserX} title="Account not ready">
        You are signed in, but your profile was not found. Please contact the administrator.
      </EmptyState>
    )
  }
  return children(auth.profile)
}
