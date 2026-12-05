import './styles.css'
import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { createApp } from 'vue'
import EvaluateApp from './react/App.jsx'
import Leaderboard from './vue/Leaderboard.vue'
import AdminPanel from './vue/AdminPanel.vue'
import { initAuth, getAuth, subscribeAuth, signOut } from './auth.js'

// React: supervisor sign-in + evaluation form.  Vue: public leaderboard + admin panel.
createRoot(document.getElementById('evaluate')).render(createElement(EvaluateApp))
createApp(Leaderboard).mount('#leaderboard')
createApp(AdminPanel).mount('#admin')

// ---- tab navigation (hash based; only three known values are ever used) ----
const VIEWS = ['leaderboard', 'evaluate', 'admin']
const views = Object.fromEntries(VIEWS.map((v) => [v, document.getElementById(v)]))
const tabs = [...document.querySelectorAll('[data-tab]')]

function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'leaderboard'
  for (const v of VIEWS) views[v].hidden = v !== name
  for (const t of tabs) {
    if (t.dataset.tab === name) t.setAttribute('aria-current', 'page')
    else t.removeAttribute('aria-current')
  }
}
window.addEventListener('hashchange', route)
route()

// ---- header controls that depend on the signed-in user ----
const signoutBtn = document.getElementById('signout')
const adminTab = document.querySelector('[data-tab="admin"]')
signoutBtn.addEventListener('click', signOut)
function syncChrome() {
  const { session, profile } = getAuth()
  signoutBtn.hidden = !session
  adminTab.hidden = profile?.role !== 'admin'
}
subscribeAuth(syncChrome)

initAuth().then(syncChrome)
