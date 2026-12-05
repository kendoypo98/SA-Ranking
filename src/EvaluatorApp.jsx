import { ClipboardCheck, FileUp, Settings as SettingsIcon, ShieldCheck, Users } from 'lucide-react'
import { useAuth, useRoute } from './hooks.js'
import Shell from './Shell.jsx'
import AuthLayout from './AuthLayout.jsx'
import Evaluate from './views/Evaluate.jsx'
import Import from './views/Import.jsx'
import Names from './views/Names.jsx'
import Admin from './views/Admin.jsx'
import Settings from './views/Settings.jsx'
import { Login, NewPassword } from './views/Login.jsx'
import { configured } from './supabase.js'

const TABS = [
  { id: 'evaluate', label: 'Evaluate', icon: ClipboardCheck },
  { id: 'import', label: 'Import', icon: FileUp },
  { id: 'names', label: 'Names', icon: Users },
  { id: 'admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]
const VIEWS = { evaluate: Evaluate, import: Import, names: Names, admin: Admin, settings: Settings }

// Evaluator page: supervisors score students and laboratories, import the lists, and manage their account;
// the administrator also gets the Admin tab. Signed-out visitors only ever see the sign-in screen.
export default function EvaluatorApp() {
  const route = useRoute(TABS.map((t) => t.id), 'evaluate')
  const auth = useAuth()
  const isAdmin = auth.profile?.role === 'admin'

  if (configured && auth.ready && (!auth.session || auth.recovery)) {
    return <AuthLayout>{auth.session ? <NewPassword /> : <Login />}</AuthLayout>
  }

  const tabs = auth.session ? TABS.filter((t) => !t.adminOnly || isAdmin) : []
  const View = VIEWS[route]
  return (
    <Shell tabs={tabs} route={route} account>
      <View />
    </Shell>
  )
}
