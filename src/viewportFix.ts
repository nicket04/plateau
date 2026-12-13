// iOS-Fehler bei installierten Web-Apps (nur mit Statusleiste „black-translucent“,
// seit Version 1.2 nutzt Plateau den Standard-Stil – dann greift diese Korrektur nicht):
// Beim Kaltstart meldet iOS eine um die Statusleiste zu kleine Fensterhöhe.
// Alles, was „unten“ festgemacht ist (die Tab-Leiste), sitzt dann zu hoch,
// bis iOS die Höhe irgendwann neu berechnet – oder auch nicht.
//
// Lösung: In der installierten App verlassen wir uns nicht auf diese Höhe,
// sondern nehmen die echte Bildschirmhöhe (screen.height) und setzen die
// Tab-Leiste von oben gemessen an die richtige Stelle (CSS: html.standalone).

const isStandalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  matchMedia('(display-mode: standalone)').matches

function applyScreenHeight() {
  const root = document.documentElement
  const long = Math.max(screen.width, screen.height)
  const short = Math.min(screen.width, screen.height)
  // iOS tauscht screen.width/height beim Drehen nicht – Ausrichtung selbst bestimmen
  const portrait = window.innerHeight >= window.innerWidth
  root.style.setProperty('--app-h', `${portrait ? long : short}px`)
}

// Nur nötig, wenn die Seite unter der Statusleiste liegt (Stil „black-translucent“):
// Dann ist der obere Sicherheitsabstand größer als 0.
function topInset(): number {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)
  const h = probe.offsetHeight
  probe.remove()
  return h
}

export function fixIosViewport() {
  if (!isStandalone() || topInset() === 0) return
  document.documentElement.classList.add('standalone')
  applyScreenHeight()
  window.addEventListener('resize', applyScreenHeight)
  window.addEventListener('orientationchange', applyScreenHeight)
  window.addEventListener('pageshow', applyScreenHeight)
}
