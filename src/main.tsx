import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import UpdatePrompt from './features/pwa/UpdatePrompt'
import { requestPersistentStorage } from './pwa/persist'
import { applyTheme, getTheme } from './ui/theme'

applyTheme(getTheme(), false)

void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>,
)
