import { useState } from 'react'
import { navigate } from '../../nav'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { Screen } from '../../components/Screen'
import { Chevron } from '../../components/ExerciseBrowser'
import { StatusCard } from './StatusCard'
import { Segmented } from '../../components/Segmented'
import { setThemePref, useThemePref, type ThemePref } from '../../theme'
import { TemplatesScreen } from './TemplatesScreen'
import { BackupScreen } from './BackupScreen'
import { formatBackupAge, getLastBackupAt, needsBackupReminder } from '../../backup'

export type MoreView = 'menu' | 'templates' | 'backup'

/** Mehr-Tab: Vorlagen, Backup, Infos. */
export function MoreScreen({ initialView = 'menu' }: { initialView?: MoreView }) {
  const [view, setViewState] = useState<MoreView>(initialView)
  const setView = (next: MoreView) =>
    navigate(next === 'menu' ? 'back' : 'forward', () => {
      setViewState(next)
      window.scrollTo(0, 0)
    })
  const themePref = useThemePref()
  const templateCount = useLiveQuery(() => db.templates.count(), [])
  const backupInfo = useLiveQuery(async () => {
    const last = await getLastBackupAt()
    return { last, remind: needsBackupReminder(last, await db.workouts.count()) }
  }, [])

  if (view === 'templates') return <TemplatesScreen onBack={() => setView('menu')} />
  if (view === 'backup') return <BackupScreen onBack={() => setView('menu')} />

  return (
    <Screen title="Mehr">
      <div className="stack">
        <ul className="list">
          <li>
            <button className="list-item" onClick={() => setView('templates')}>
              <span className="list-item-main">
                <span>Vorlagen</span>
                <small className="muted">
                  {templateCount === undefined ? '…' : templateCount === 0 ? 'noch keine' : `${templateCount} gespeichert`}
                </small>
              </span>
              <Chevron />
            </button>
          </li>
          <li>
            <button className="list-item" onClick={() => setView('backup')}>
              <span className="list-item-main">
                <span>Backup & Export</span>
                <small className="muted">
                  {!backupInfo ? '…' : `Letztes Backup: ${formatBackupAge(backupInfo.last)}`}
                </small>
              </span>
              {backupInfo?.remind && <span className="dot" aria-label="Backup empfohlen" />}
              <Chevron />
            </button>
          </li>
        </ul>
        <section className="card">
          <h2>Darstellung</h2>
          <Segmented<ThemePref>
            ariaLabel="Darstellung"
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Hell' },
              { value: 'dark', label: 'Dunkel' },
            ]}
            value={themePref}
            onChange={setThemePref}
          />
        </section>
        <StatusCard />
        <button className="btn-secondary" onClick={() => location.reload()}>
          Neu laden
        </button>
      </div>
    </Screen>
  )
}
