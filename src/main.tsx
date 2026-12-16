import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ApplyPage from './components/ApplyPage'
import Manage from './components/Manage'
import { route } from './lib/route'
import './app-extra.css'
function Root() {
  const [claiming, setClaiming] = useState(route.page === 'manage')
  if (route.page === 'apply') return <ApplyPage token={route.token} />
  if (route.page === 'manage' && claiming) return <Manage token={route.token} done={id => {
    if (id) try { localStorage.setItem('moilnal.meeting', id) } catch { /* 첫 모임이 열린다 */ }
    setClaiming(false)
  }} />
  return <App />
}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Root /></React.StrictMode>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js') })
}
