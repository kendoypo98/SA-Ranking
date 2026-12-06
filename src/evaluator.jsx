// Evaluator page (evaluator.html): supervisor sign-in, rating form and admin panel.
import './index.css'
import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import EvaluatorApp from './EvaluatorApp.jsx'
import { initAuth } from './auth.js'
import { initTheme } from './theme.js'
import { initOffline } from './offline.js'
import { startTermWatch } from './term.js'

initTheme()
initAuth()
initOffline()
startTermWatch()
// Offline: keep the page itself available when the signal drops (see public/sw.js). Production only.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <EvaluatorApp />
  </StrictMode>,
)
