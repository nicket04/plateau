import { useState } from 'react'
import { navigate } from '../../nav'
import { useLiveQuery } from 'dexie-react-hooks'
import { Screen } from '../../components/Screen'
import { Chevron } from '../../components/ExerciseBrowser'
import { StatusCard } from './StatusCard'
import { Segmented } from '../../components/Segmented'
import { setScheme, setThemePref, useScheme, useThemePref, type Scheme, type ThemePref } from '../../theme'
import { BackupScreen } from './BackupScreen'
import { formatBackupAge, getLastBackupAt } from '../../backup'

type MoreView = 'menu' | 'backup'

/** Farbschemata zur Auswahl; die Kreise zeigen Hell, Dunkel und (falls vorhanden) den Akzent. */
const SCHEMES: { id: Scheme; name: string; colors: string[] }[] = [
  { id: 'asphalt', name: 'Paper & Asphalt', colors: ['#EFEDE3', '#302F2C'] },
  { id: 'blaurot', name: 'Blau & Rot', colors: ['#ECE5DC', '#0B68AE', '#BA2B2A'] },
]

/** Mehr-Tab: Backup, Darstellung, Infos. (Vorlagen liegen im Training-Tab.) */
export function MoreScreen() {
  const [view, setViewState] = useState<MoreView>('menu')
  const setView = (next: MoreView) =>
    navigate(next === 'menu' ? 'back' : 'forward', () => {
      setViewState(next)
      window.scrollTo(0, 0)
    })
  const themePref = useThemePref()
  const scheme = useScheme()
  const lastBackup = useLiveQuery(async () => ({ at: await getLastBackupAt() }), [])

  if (view === 'backup') return <BackupScreen onBack={() => setView('menu')} />

  return (
    <Screen title="Mehr">
      <div className="stack">
        <ul className="list">
          <li>
            <button className="list-item" onClick={() => setView('backup')}>
              <span className="list-item-main">
                <span>Backup & Export</span>
                <small className="muted">
                  {!lastBackup ? '…' : `Letztes Backup: ${formatBackupAge(lastBackup.at)}`}
                </small>
              </span>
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
          <h2 className="card-sub">Farben</h2>
          <div className="scheme-picker" role="radiogroup" aria-label="Farbschema">
            {SCHEMES.map((s) => (
              <button
                key={s.id}
                role="radio"
                aria-checked={scheme === s.id}
                className={scheme === s.id ? 'scheme-opt active' : 'scheme-opt'}
                onClick={() => setScheme(s.id)}
              >
                <span className="scheme-swatch" aria-hidden>
                  {s.colors.map((c) => (
                    <span key={c} style={{ background: c }} />
                  ))}
                </span>
                {s.name}
              </button>
            ))}
          </div>
        </section>
        <StatusCard />
        <button className="btn-secondary" onClick={() => location.reload()}>
          Neu laden
        </button>
      </div>
    </Screen>
  )
}
