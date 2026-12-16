import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ApplyPage from './components/ApplyPage'
const route = window.location.pathname.match(/^(?:\/v2\/preview\/[^/]+)?\/apply(?:\/([^/]+))?\/?$/)
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{route ? <ApplyPage token={route[1] || ''} /> : <App />}</React.StrictMode>
)
