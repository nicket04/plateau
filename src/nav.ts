import { flushSync } from 'react-dom'

// Seitenwechsel wie in iOS: Vorwärts schiebt sich die neue Seite von rechts über die alte,
// zurück gleitet die aktuelle Seite nach rechts weg. Umgesetzt mit der View Transitions API
// (Safari ab iOS 18). Ältere Geräte oder „Bewegung reduzieren“ wechseln ohne Animation.

export type NavDirection = 'forward' | 'back'

type TransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void> | void) => { ready: Promise<void>; finished: Promise<void> }
}

/** Richtung aus der Tiefe der Ansichten: tiefer = vorwärts, flacher = zurück. */
export function directionFor(fromDepth: number, toDepth: number): NavDirection {
  return toDepth < fromDepth ? 'back' : 'forward'
}

/**
 * Wartet kurz, bis der neue Bildschirm steht. Viele Bildschirme laden ihre Daten erst nach dem
 * ersten Zeichnen – ohne Warten würde eine leere Seite hereingleiten. Meist dauert das nur
 * wenige Millisekunden; höchstens maxMs, damit sich ein Tipp nie verzögert anfühlt.
 */
function waitForScreen(maxMs = 120): Promise<void> {
  const start = performance.now()
  return new Promise((resolve) => {
    const check = () => {
      if (document.querySelector('.app-header') || performance.now() - start > maxMs) resolve()
      else setTimeout(check, 10)
    }
    check()
  })
}

/** Ansicht wechseln (update ändert den React-State), mit Übergang in der gegebenen Richtung. */
export function navigate(direction: NavDirection, update: () => void): void {
  const doc = document as TransitionDocument
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update()
    return
  }
  const root = document.documentElement
  root.dataset.nav = direction
  const transition = doc.startViewTransition(async () => {
    flushSync(update)
    await waitForScreen()
  })
  // Startet ein neuer Wechsel, bevor dieser fertig ist (schnelles Tippen/Wischen), bricht der
  // Browser die Animation ab – das ist gewollt und kein Fehler.
  transition.ready.catch(() => {})
  transition.finished.finally(() => {
    if (root.dataset.nav === direction) delete root.dataset.nav
  })
}
