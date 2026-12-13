// iOS-Fehler bei installierten Web-Apps (Statusleiste „black-translucent“):
// Beim Kaltstart rechnet iOS die Bildschirmhöhe um die Statusleiste zu klein.
// Fest unten platzierte Elemente (die Tab-Leiste) sitzen dann zu hoch, bis die
// Seite einmal länger als der Bildschirm wird. Das erzwingen wir hier kurz beim Start.

const isStandalone = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  matchMedia('(display-mode: standalone)').matches

function nudgeViewport() {
  if (window.scrollY > 0) return // Nutzer scrollt bereits – nichts anfassen
  const spacer = document.createElement('div')
  spacer.style.cssText = 'height:200vh;width:1px;pointer-events:none;visibility:hidden'
  document.body.appendChild(spacer)
  window.scrollTo(0, 1)
  requestAnimationFrame(() => {
    window.scrollTo(0, 0)
    spacer.remove()
  })
}

export function fixIosViewport() {
  if (!isStandalone()) return
  // nach dem ersten Zeichnen und nach dem Zurückholen aus dem Hintergrund
  requestAnimationFrame(() => setTimeout(nudgeViewport, 50))
  window.addEventListener('pageshow', () => setTimeout(nudgeViewport, 50))
}
