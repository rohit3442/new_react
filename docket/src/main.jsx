import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Polyfill window.storage for the Docket app
if (!window.storage) {
  window.storage = {
    async get(key, defaultValue) {
      try {
        const value = localStorage.getItem(key)
        return value ? { value } : { value: defaultValue }
      } catch {
        return { value: defaultValue }
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
        return true
      } catch {
        return false
      }
    },
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
