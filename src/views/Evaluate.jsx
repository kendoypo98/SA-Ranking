import Gate from './Gate.jsx'
import EvaluateForm from './EvaluateForm.jsx'
import AdminOverview from './AdminOverview.jsx'

export default function Evaluate() {
  return (
    <Gate>
      {(profile) =>
        profile.role === 'admin' ? (
          <AdminOverview />
        ) : (
          <EvaluateForm profile={profile} />
        )
      }
    </Gate>
  )
}
