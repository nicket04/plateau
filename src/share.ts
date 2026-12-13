/**
 * Datei weitergeben: auf dem iPhone über das Teilen-Menü (z. B. „In Dateien sichern“),
 * sonst als normaler Download.
 * Rückgabe: 'shared' | 'downloaded' | 'cancelled' (Teilen-Menü geschlossen, nichts gesichert).
 */
export async function shareOrDownload(fileName: string, content: string, mime: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([content], fileName, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // Teilen nicht möglich (z. B. fehlende Berechtigung) → auf Download ausweichen.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
