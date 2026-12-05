// Evaluator page (evaluator.html): supervisor sign-in, rating form and admin panel.
import './index.css'
import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import EvaluatorApp from './EvaluatorApp.jsx'
import { initAuth } from './auth.js'
import { initTheme } from './theme.js'

initTheme()
initAuth()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <EvaluatorApp />
  </StrictMode>,
)
