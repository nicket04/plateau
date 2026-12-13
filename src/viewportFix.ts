// iOS-Fehler bei installierten Web-Apps (Statusleiste „black-translucent“):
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

export function fixIosViewport() {
  if (!isStandalone()) return
  document.documentElement.classList.add('standalone')
  applyScreenHeight()
  window.addEventListener('resize', applyScreenHeight)
  window.addEventListener('orientationchange', applyScreenHeight)
  window.addEventListener('pageshow', applyScreenHeight)
}
