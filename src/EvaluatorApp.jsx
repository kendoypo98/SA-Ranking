import { CalendarRange, ClipboardCheck, FileUp, KeyRound, Settings as SettingsIcon, SlidersHorizontal, UserPlus } from 'lucide-react'
import { useEffect } from 'react'
import { useAuth, useRoute } from './hooks.js'
import { startActivity, stopActivity } from './activity.js'
import Shell from './Shell.jsx'
import AuthLayout from './AuthLayout.jsx'
import OfflineBar from './OfflineBar.jsx'
import Evaluate from './views/Evaluate.jsx'
import Import from './views/Import.jsx'
import Manage from './views/Manage.jsx'
import Settings from './views/Settings.jsx'
import Accounts from './views/Accounts.jsx'
import Semester from './views/Semester.jsx'
import { Login, NewPassword } from './views/Login.jsx'
import { configured } from './supabase.js'

const TABS = [
  { id: 'evaluate', label: 'Evaluate', icon: ClipboardCheck },
  { id: 'import', label: 'Import', icon: FileUp },
  { id: 'manage', label: 'Manage', icon: SlidersHorizontal },
  { id: 'semester', label: 'Semester', icon: CalendarRange, needs: 'can_create_evaluators' },
  { id: 'accounts', label: 'Accounts', icon: UserPlus, needs: 'can_create_evaluators' },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]
const VIEWS = { evaluate: Evaluate, import: Import, manage: Manage, semester: Semester, accounts: Accounts, settings: Settings }
// Old bookmarks: the former "Names" and "Admin" tabs are now Manage.
const ALIAS = { names: 'manage', admin: 'manage' }

// Evaluator page: supervisors score students and laboratories, import the lists, and manage their account;
// Every signed-in evaluator (supervisor or admin) can open every page. Signed-out visitors only see sign-in.
export default function EvaluatorApp() {
  const raw = useRoute([...TABS.map((t) => t.id), ...Object.keys(ALIAS)], 'evaluate')
  const route = ALIAS[raw] ?? raw
  const auth = useAuth()
  const userId = auth.session?.user.id
  // Live feed + notifications for the signed-in evaluator (stops on sign-out).
  useEffect(() => {
    if (!userId) return
    startActivity(userId)
    return stopActivity
  }, [userId])

  if (configured && auth.ready && (!auth.session || auth.recovery)) {
    return <AuthLayout>{auth.session ? <NewPassword /> : <Login />}</AuthLayout>
  }

  // Every signed-in evaluator gets every page, except "Accounts", which only the one designated account sees.
  const tabs = auth.session ? TABS.filter((t) => !t.needs || auth.profile?.[t.needs]) : []
  const View = VIEWS[route]
  return (
    <Shell tabs={tabs} route={route} account banner={auth.session ? <OfflineBar /> : null}>
      {auth.session?.user.user_metadata?.temp_password && route !== 'settings' && (
        <a
          href="#settings"
          className="mb-6 flex items-center gap-3 rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200"
        >
          <KeyRound className="size-4 shrink-0" aria-hidden="true" />
          You are using a temporary password. Tap here to choose your own in Settings.
        </a>
      )}
      <View />
    </Shell>
  )
}
