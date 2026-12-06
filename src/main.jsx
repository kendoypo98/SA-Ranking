// Public leaderboard page (index.html). Read-only: no sign-in, no navigation to anything else.
import './index.css'
import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import Shell from './Shell.jsx'
import Leaderboard from './views/Leaderboard.jsx'
import { initTheme } from './theme.js'
import { startTermWatch } from './term.js'

initTheme()
startTermWatch()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Shell>
      <Leaderboard />
    </Shell>
  </StrictMode>,
)
