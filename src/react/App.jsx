import { useSyncExternalStore } from 'react'
import { getAuth, subscribeAuth } from '../auth.js'
import { configured } from '../supabase.js'
import { Login, NewPassword } from './Login.jsx'
import EvaluateForm from './EvaluateForm.jsx'

export default function App() {
  const auth = useSyncExternalStore(subscribeAuth, getAuth)

  if (!configured) {
    return (
      <div className="card">
        <h2>Setup needed</h2>
        <p>The database is not connected yet. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see README), then rebuild.</p>
      </div>
    )
  }
  if (!auth.ready) return <p className="muted">Loading…</p>
  if (auth.recovery && auth.session) return <NewPassword />
  if (!auth.session) return <Login />

  if (!auth.profile) {
    return (
      <div className="card">
        <h2>Account not ready</h2>
        <p>You are signed in, but your profile was not found. Please contact the administrator.</p>
      </div>
    )
  }
  if (auth.profile.role === 'admin') {
    return (
      <div className="card">
        <h2>Administrator account</h2>
        <p>Administrators manage students and track progress in the <a href="#admin">Admin</a> tab. Ratings are entered by supervisors.</p>
      </div>
    )
  }
  return <EvaluateForm profile={auth.profile} />
}
