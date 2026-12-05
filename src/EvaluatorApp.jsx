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
  { id: 'admin', label: 'Manage', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]
const VIEWS = { evaluate: Evaluate, import: Import, names: Names, admin: Admin, settings: Settings }

// Evaluator page: supervisors score students and laboratories, import the lists, and manage their account;
// Every signed-in evaluator (supervisor or admin) can open every page. Signed-out visitors only see sign-in.
export default function EvaluatorApp() {
  const route = useRoute(TABS.map((t) => t.id), 'evaluate')
  const auth = useAuth()

  if (configured && auth.ready && (!auth.session || auth.recovery)) {
    return <AuthLayout>{auth.session ? <NewPassword /> : <Login />}</AuthLayout>
  }

  const tabs = auth.session ? TABS : [] // every signed-in evaluator gets every page
  const View = VIEWS[route]
  return (
    <Shell tabs={tabs} route={route} account>
      <View />
    </Shell>
  )
}
