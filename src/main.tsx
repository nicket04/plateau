import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { requestPersistentStorage } from './storage'
import { ensureSeeded } from './seed'
import { fixIosViewport } from './viewportFix'
import { initTheme } from './theme'
// Schriften liegen in der App (offline verfügbar): Inter Tight für Titel, Inter für alles andere.
import '@fontsource/inter-tight/latin-600.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './index.css'

// Service Worker registrieren (nur im Build aktiv). Findet er eine neue Version,
// installiert er sie und lädt die App einmal neu (Daten liegen in IndexedDB und bleiben).
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    // iOS hält die App oft tagelang im Hintergrund, ohne sie neu zu starten.
    // Deshalb auch beim Zurückholen in den Vordergrund nach einer neuen Version fragen.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void registration.update()
    })
  },
})
void requestPersistentStorage()
void ensureSeeded()
initTheme()
fixIosViewport()

// Ist die Bildschirmtastatur offen (ein Eingabefeld hat den Fokus), wird die Tab-Leiste
// ausgeblendet – sonst schiebt iOS sie teils über die Tastatur und verdeckt Felder.
const isTextField = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'file'].includes(el.type))
document.addEventListener('focusin', (e) => {
  if (isTextField(e.target)) document.body.classList.add('keyboard-open')
})
document.addEventListener('focusout', () => {
  // kurz warten: beim Wechsel zwischen zwei Feldern nicht flackern
  setTimeout(() => {
    if (!isTextField(document.activeElement)) document.body.classList.remove('keyboard-open')
  }, 50)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
