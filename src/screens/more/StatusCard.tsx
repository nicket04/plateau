import { useEffect, useState } from 'react'
import { db } from '../../db'
import { requestPersistentStorage, type PersistState } from '../../storage'

/** Zeigt, ob Datenbank, dauerhafter Speicher und Offline-Modus funktionieren. */
export function StatusCard() {
  const [dbOk, setDbOk] = useState<boolean | null>(null)
  const [persist, setPersist] = useState<PersistState | null>(null)
  const swSupported = 'serviceWorker' in navigator
  const [swActive, setSwActive] = useState(false)

  useEffect(() => {
    db.open().then(() => setDbOk(true), () => setDbOk(false))
    requestPersistentStorage().then(setPersist)
    navigator.serviceWorker?.getRegistration().then((r) => setSwActive(!!r?.active))
  }, [])

  return (
    <section className="card">
      <h2>Status</h2>
      <Row label="Datenbank" value={dbOk === null ? '…' : dbOk ? 'bereit' : 'Fehler'} />
      <Row
        label="Dauerhafter Speicher"
        value={
          persist === null ? '…'
          : persist === 'granted' ? 'aktiv'
          : persist === 'denied' ? 'nicht gewährt'
          : 'nur über HTTPS'
        }
      />
      <Row
        label="Offline-Modus"
        value={!swSupported ? 'nur über HTTPS' : swActive ? 'aktiv' : 'inaktiv (nur im Build)'}
      />
      <Row
        label="Version"
        value={`${__APP_VERSION__} · ${new Date(__BUILD_TIME__).toLocaleString('de-DE', {
          day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
        })}`}
      />
    </section>
  )
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row">
      <span>{label}</span>
      <span className="muted status-value">{value}</span>
    </div>
  )
}
