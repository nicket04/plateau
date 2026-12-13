import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  backupFileName, buildCsv, exportBackup, formatBackupAge, getLastBackupAt, importBackup, parseBackup,
  setLastBackupAt, summarizeBackup,
} from '../../backup'
import { shareOrDownload } from '../../share'
import { Screen } from '../../components/Screen'

type Message = { kind: 'ok' | 'error'; text: string } | null

/** Export (JSON/CSV) und Import. */
export function BackupScreen({ onBack }: { onBack: () => void }) {
  // Daten schon vorab laden: iOS erlaubt das Teilen-Menü nur direkt nach dem Tippen,
  // ein langsamer Datenbank-Zugriff dazwischen würde es blockieren.
  const backup = useLiveQuery(() => exportBackup(), [])
  const lastBackupAt = useLiveQuery(() => getLastBackupAt(), [])
  const [message, setMessage] = useState<Message>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function exportJson() {
    if (!backup) return
    const file = { ...backup, exportedAt: new Date().toISOString() }
    const result = await shareOrDownload(backupFileName('json'), JSON.stringify(file, null, 1), 'application/json')
    if (result === 'cancelled') return
    await setLastBackupAt()
    setMessage({ kind: 'ok', text: 'Backup erstellt. Bewahre die Datei z. B. in iCloud Drive auf.' })
  }

  async function exportCsv() {
    if (!backup) return
    await shareOrDownload(backupFileName('csv'), buildCsv(backup.data), 'text/csv')
  }

  async function importFile(file: File) {
    setMessage(null)
    try {
      const parsed = parseBackup(await file.text())
      const ok = confirm(
        `${summarizeBackup(parsed)}.\n\nAlle Daten auf diesem Gerät werden dadurch ERSETZT. Fortfahren?`,
      )
      if (!ok) return
      await importBackup(parsed)
      setMessage({ kind: 'ok', text: 'Import abgeschlossen. Alle Daten wurden wiederhergestellt.' })
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Import fehlgeschlagen.' })
    }
  }

  const workoutCount = backup?.data.workouts.length ?? 0
  const setCount = backup?.data.sets.length ?? 0

  return (
    <Screen title="Backup" onBack={onBack} backLabel="Mehr">
      <div className="stack">
        <p className="muted subtitle">
          Deine Daten liegen nur auf diesem Gerät. Ein Backup schützt sie, falls das iPhone verloren geht oder Safari
          Website-Daten löscht.
        </p>

        <section className="card form">
          <h2>Sichern</h2>
          <div className="row">
            <span>Letztes Backup</span>
            <span className="muted">
              {formatBackupAge(lastBackupAt)}
            </span>
          </div>
          <div className="row">
            <span>Inhalt</span>
            <span className="muted">
              {workoutCount} Trainings · {setCount} Sätze
            </span>
          </div>
          <button className="btn-primary btn-large" onClick={exportJson} disabled={!backup}>
            Backup exportieren (JSON)
          </button>
          <small className="muted">
            Im Teilen-Menü „In Dateien sichern“ wählen. Mit dieser Datei lässt sich alles wiederherstellen.
          </small>
        </section>

        <section className="card form">
          <h2>Tabelle</h2>
          <button className="btn-secondary" onClick={exportCsv} disabled={!backup || setCount === 0}>
            Sätze als CSV exportieren
          </button>
          <small className="muted">Zum Anschauen in Numbers oder Excel. Nicht zum Wiederherstellen geeignet.</small>
        </section>

        <section className="card form">
          <h2>Wiederherstellen</h2>
          <button className="btn-secondary danger" onClick={() => fileInput.current?.click()}>
            Backup importieren …
          </button>
          <small className="muted">Ersetzt alle Daten auf diesem Gerät. Vorher wird nachgefragt.</small>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = '' // gleiche Datei erneut wählbar
              if (f) void importFile(f)
            }}
          />
        </section>

        {message && <p className={message.kind === 'error' ? 'error' : 'success'}>{message.text}</p>}
      </div>
    </Screen>
  )
}
