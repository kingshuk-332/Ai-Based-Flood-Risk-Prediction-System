import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

const PRELOAD_RELOAD_GUARD_KEY = 'floodpred_vite_preload_reloaded'

window.addEventListener('vite:preloadError', (event) => {
  if (window.__DISABLE_PRELOAD_RELOAD__) {
    return
  }
  try {
    if (window.sessionStorage.getItem(PRELOAD_RELOAD_GUARD_KEY) === '1') {
      return
    }
    window.sessionStorage.setItem(PRELOAD_RELOAD_GUARD_KEY, '1')
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
