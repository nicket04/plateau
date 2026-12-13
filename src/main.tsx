import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { requestPersistentStorage } from './storage'
import { ensureSeeded } from './seed'
import './index.css'

// Service Worker registrieren (nur im Build aktiv; lädt Updates automatisch).
registerSW({ immediate: true })
void requestPersistentStorage()
void ensureSeeded()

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
