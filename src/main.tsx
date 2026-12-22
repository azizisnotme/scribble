import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { CountdownHud } from '@/components/CountdownHud'
import { initUiTheme } from '@/lib/theme'
import { migrateLegacyDraft } from '@/lib/live-draft'
import { initializeStorage } from '@/lib/storage'
import { AppErrorBoundary } from '@/components/AppErrorBoundary'

initUiTheme()
initializeStorage()

const root = createRoot(document.getElementById('root')!)
const overlay = new URLSearchParams(window.location.search).get('overlay')

if (overlay === 'countdown') {
  document.documentElement.classList.add('overlay-clear')
  root.render(<CountdownHud />)
} else {
  migrateLegacyDraft()
  void Promise.all([import('./App'), import('@/contexts/AuthContext')]).then(([{ default: App }, { AuthProvider }]) => root.render(
    <StrictMode>
      <AppErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AppErrorBoundary>
    </StrictMode>,
  )).catch(() => { document.getElementById('root')!.textContent = 'Scribble could not load. Restart the app.' })
}
