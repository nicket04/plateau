export type PersistState = 'granted' | 'denied' | 'unavailable'

/**
 * Bittet den Browser, unsere Daten nicht automatisch zu löschen.
 * iOS kann sonst Website-Daten bei Speichermangel oder nach längerer Nichtnutzung entfernen.
 * Funktioniert nur über HTTPS (bzw. localhost).
 */
export async function requestPersistentStorage(): Promise<PersistState> {
  if (!navigator.storage?.persist) return 'unavailable'
  if (await navigator.storage.persisted()) return 'granted'
  return (await navigator.storage.persist()) ? 'granted' : 'denied'
}
