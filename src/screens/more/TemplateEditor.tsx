import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Template } from '../../db'
import { moveItem } from '../../logic'
import { blankTemplate, deleteTemplate, saveTemplate } from '../../templateStore'
import { Screen } from '../../components/Screen'
import { ExerciseBrowser } from '../../components/ExerciseBrowser'

interface Props {
  template?: Template
  onClose: () => void
}

/** Vorlage bearbeiten: Name, Übungen hinzufügen/entfernen, Reihenfolge ändern. */
export function TemplateEditor({ template, onClose }: Props) {
  const isNew = !template
  const [draft, setDraft] = useState<Template>(() => template ?? blankTemplate())
  const [picking, setPicking] = useState(isNew)
  const [error, setError] = useState<string | null>(null)
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const byId = new Map(exercises?.map((e) => [e.id, e]))

  const setIds = (exerciseIds: string[]) => setDraft((d) => ({ ...d, exerciseIds }))
  const move = (from: number, to: number) => setIds(moveItem(draft.exerciseIds, from, to))
  const toggle = (id: string) =>
    setIds(draft.exerciseIds.includes(id) ? draft.exerciseIds.filter((x) => x !== id) : [...draft.exerciseIds, id])

  async function save() {
    if (!draft.name.trim()) return setError('Bitte einen Namen eingeben.')
    if (draft.exerciseIds.length === 0) return setError('Füge mindestens eine Übung hinzu.')
    await saveTemplate(draft)
    onClose()
  }

  async function remove() {
    if (!confirm(`Vorlage „${draft.name}“ löschen? Deine bisherigen Trainings bleiben erhalten.`)) return
    await deleteTemplate(draft.id)
    onClose()
  }

  // Übungsauswahl: antippen fügt hinzu bzw. entfernt wieder.
  if (picking) {
    return (
      <Screen
        title="Übungen wählen"
        onBack={() => setPicking(false)}
        backLabel="Vorlage"
        action={<button className="header-btn strong" onClick={() => setPicking(false)}>Fertig</button>}
      >
        <p className="muted subtitle">
          {draft.exerciseIds.length} ausgewählt · Reihenfolge = Reihenfolge des Antippens
        </p>
        <ExerciseBrowser
          exercises={exercises?.filter((e) => !e.archived)}
          onPick={(e) => toggle(e.id)}
          badge={(e) => {
            const pos = draft.exerciseIds.indexOf(e.id)
            return pos >= 0 ? <span className="count-badge done">{pos + 1}</span> : <span className="count-badge" />
          }}
        />
        <button className="btn-primary btn-large sticky-bottom" onClick={() => setPicking(false)}>
          Fertig ({draft.exerciseIds.length})
        </button>
      </Screen>
    )
  }

  return (
    <Screen title={isNew ? 'Neue Vorlage' : 'Vorlage bearbeiten'} onBack={onClose} backLabel="Abbrechen">
      <div className="stack">
        <section className="card form">
          <label className="field">
            <span>Name</span>
            <input
              className="input"
              value={draft.name}
              onChange={(e) => {
                setDraft((d) => ({ ...d, name: e.target.value }))
                setError(null)
              }}
              placeholder="z. B. Push, Pull, Beine"
              autoCapitalize="words"
            />
          </label>
        </section>

        <section className="list-group">
          <h2>Übungen ({draft.exerciseIds.length})</h2>
          {draft.exerciseIds.length > 0 && (
            <ul className="list">
              {draft.exerciseIds.map((id, i) => (
                <li key={id} className="template-row">
                  <span className="template-no">{i + 1}</span>
                  <span className="list-item-main">
                    <span>{byId.get(id)?.name ?? 'Gelöschte Übung'}</span>
                  </span>
                  <button className="icon-btn" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Nach oben">
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => move(i, i + 1)}
                    disabled={i === draft.exerciseIds.length - 1}
                    aria-label="Nach unten"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                  <button className="icon-btn" onClick={() => toggle(id)} aria-label="Entfernen">
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <button className="btn-secondary" onClick={() => setPicking(true)}>
          + Übungen hinzufügen
        </button>

        {error && <p className="error">{error}</p>}

        <button className="btn-primary btn-large" onClick={save}>
          {isNew ? 'Vorlage anlegen' : 'Speichern'}
        </button>
        {!isNew && (
          <button className="btn-secondary danger" onClick={remove}>
            Vorlage löschen
          </button>
        )}
      </div>
    </Screen>
  )
}
