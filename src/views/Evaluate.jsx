import { ShieldCheck } from 'lucide-react'
import { EmptyState } from '../ui.jsx'
import Gate from './Gate.jsx'
import EvaluateForm from './EvaluateForm.jsx'

export default function Evaluate() {
  return (
    <Gate>
      {(profile) =>
        profile.role === 'admin' ? (
          <EmptyState icon={ShieldCheck} title="Administrator account">
            Administrators manage lists and track progress in the{' '}
            <a href="#admin" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Manage</a> tab. Scores are entered by supervisors.
          </EmptyState>
        ) : (
          <EvaluateForm profile={profile} />
        )
      }
    </Gate>
  )
}
