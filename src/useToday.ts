import { useSyncExternalStore } from 'react'
import { todayISO } from './logic'

// iOS lässt die App oft tagelang im Hintergrund offen. Damit „heute“ nach Mitternacht
// stimmt, wird das Datum beim Zurückholen in den Vordergrund und jede Minute neu geprüft.

function subscribe(cb: () => void) {
  document.addEventListener('visibilitychange', cb)
  window.addEventListener('pageshow', cb)
  const timer = setInterval(cb, 60_000)
  return () => {
    document.removeEventListener('visibilitychange', cb)
    window.removeEventListener('pageshow', cb)
    clearInterval(timer)
  }
}

/** Heutiges Datum (YYYY-MM-DD), wechselt um Mitternacht auch in einer offenen App. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => todayISO())
}
