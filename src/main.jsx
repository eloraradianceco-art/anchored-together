import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ResetPassword from './components/ResetPassword.jsx'

// A password-reset link returns here with #...type=recovery
const hash = window.location.hash
const isReset = hash.includes('type=recovery')

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isReset ? <ResetPassword /> : <App />}
  </React.StrictMode>
)
