import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startAppUpdates } from './lib/appUpdate'
import { captureInstallPrompt } from './lib/installPrompt'
import './index.css'
import App from './App.tsx'

captureInstallPrompt()
startAppUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
