import { useState } from 'react'
import { navigate } from '../../nav'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { compareByName } from '../../exercise'
import { Screen } from '../../components/Screen'
import { Chevron } from '../../components/ExerciseBrowser'
import { TemplateEditor } from './TemplateEditor'

/** Liste aller Vorlagen → Vorlage bearbeiten. */
export function TemplatesScreen({ onBack }: { onBack: () => void }) {
  const templates = useLiveQuery(() => db.templates.toArray().then((ts) => ts.sort(compareByName)), [])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  // null = Liste; 'new' = neue Vorlage; sonst ID
  const [editing, setEditingState] = useState<string | null>(null)
  const setEditing = (next: string | null) =>
    navigate(next === null ? 'back' : 'forward', () => {
      setEditingState(next)
      window.scrollTo(0, 0)
    })

  if (editing !== null) {
    const existing = editing === 'new' ? undefined : templates?.find((t) => t.id === editing)
    if (editing !== 'new' && !existing) return null
    return <TemplateEditor key={editing} template={existing} onClose={() => setEditing(null)} />
  }

  const exName = new Map(exercises?.map((e) => [e.id, e.name]))

  return (
    <Screen
      title="Vorlagen"
      onBack={onBack}
      backLabel="Mehr"
      action={
        <button className="header-btn icon" onClick={() => setEditing('new')} aria-label="Neue Vorlage">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
        </button>
      }
    >
      <div className="stack">
        {templates?.length === 0 && (
          <p className="muted center">
            Mit Vorlagen startest du ein Training mit festen Übungen, z. B. „Push“, „Pull“ oder „Beine“.
          </p>
        )}
        {templates && templates.length > 0 && (
          <ul className="list">
            {templates.map((t) => (
              <li key={t.id}>
                <button className="list-item" onClick={() => setEditing(t.id)}>
                  <span className="list-item-main">
                    <span>{t.name}</span>
                    <small className="muted">
                      {t.exerciseIds.length === 0
                        ? 'keine Übungen'
                        : t.exerciseIds.map((id) => exName.get(id)).filter(Boolean).join(', ')}
                    </small>
                  </span>
                  <Chevron />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button className={templates?.length ? 'btn-secondary' : 'btn-primary btn-large'} onClick={() => setEditing('new')}>
          + Neue Vorlage
        </button>
      </div>
    </Screen>
  )
}
