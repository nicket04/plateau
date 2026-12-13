import { useState } from 'react'
import { db, newId, type Category, type Exercise, type Load } from '../db'
import { CATEGORIES, hasValidMeasures, normalizeExercise } from '../exercise'
import { Screen } from '../components/Screen'
import { Segmented } from '../components/Segmented'
import { Toggle } from '../components/Toggle'

interface Props {
  /** Fehlt bei einer neuen Übung. */
  exercise?: Exercise
  defaultCategory: Category
  /** Nach dem Speichern wird die gespeicherte Übung übergeben. */
  onClose: (saved?: Exercise) => void
}

function blankExercise(category: Category): Exercise {
  return {
    id: newId(),
    name: '',
    category,
    note: '',
    isCustom: true,
    archived: false,
    createdAt: Date.now(),
    load: 'weight',
    perDumbbell: false,
    tracksReps: true,
    tracksTime: false,
    chartMetric: 'weight',
    showChart: true,
  }
}

export function ExerciseEditor({ exercise, defaultCategory, onClose }: Props) {
  const isNew = !exercise
  const [draft, setDraft] = useState<Exercise>(() => exercise ?? blankExercise(defaultCategory))
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof Exercise>(key: K, value: Exercise[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setError(null)
  }

  async function save() {
    const ex = normalizeExercise(draft)
    if (!ex.name) return setError('Bitte einen Namen eingeben.')
    if (!hasValidMeasures(ex)) return setError('Wähle mindestens Wiederholungen oder Zeit.')
    await db.exercises.put(ex)
    onClose(ex)
  }

  async function toggleArchive() {
    await db.exercises.update(draft.id, { archived: !draft.archived })
    onClose()
  }

  async function remove() {
    const used = await db.workoutExercises.where('exerciseId').equals(draft.id).count()
    if (used > 0) {
      alert(
        `„${draft.name}“ kommt in ${used} Training${used === 1 ? '' : 's'} vor und kann daher nicht gelöscht werden. ` +
          'Archiviere die Übung stattdessen – dann verschwindet sie aus der Liste, dein Verlauf bleibt erhalten.',
      )
      return
    }
    if (!confirm(`„${draft.name}“ endgültig löschen?`)) return
    await db.transaction('rw', db.exercises, db.templates, async () => {
      await db.exercises.delete(draft.id)
      // Aus Vorlagen entfernen, falls dort verwendet.
      await db.templates.toCollection().modify((t) => {
        t.exerciseIds = t.exerciseIds.filter((id) => id !== draft.id)
      })
    })
    onClose()
  }

  return (
    <Screen
      title={isNew ? 'Neue Übung' : 'Übung bearbeiten'}
      onBack={() => onClose()}
      backLabel="Abbrechen"
    >
      <div className="stack">
        <section className="card form">
          <label className="field">
            <span>Name</span>
            <input
              className="input"
              value={draft.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="z. B. Schrägbankdrücken"
              autoFocus={isNew}
              autoCapitalize="words"
            />
          </label>
          <label className="field">
            <span>Kategorie</span>
            <select
              className="input"
              value={draft.category}
              onChange={(e) => set('category', e.target.value as Category)}
            >
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </section>

        <section className="card form">
          <h2>Messwerte pro Satz</h2>
          <Segmented<Load>
            ariaLabel="Belastung"
            value={draft.load}
            onChange={(v) => set('load', v)}
            options={[
              { value: 'weight', label: 'Gewicht' },
              { value: 'level', label: 'Stufe' },
              { value: 'none', label: 'Keine' },
            ]}
          />
          {draft.load === 'weight' && (
            <Toggle
              label="Gewicht pro Hantel"
              hint="Für Kurzhantel-Übungen: Gewicht einer Hantel eintragen"
              checked={draft.perDumbbell}
              onChange={(v) => set('perDumbbell', v)}
            />
          )}
          <Toggle label="Wiederholungen" checked={draft.tracksReps} onChange={(v) => set('tracksReps', v)} />
          <Toggle label="Zeit" checked={draft.tracksTime} onChange={(v) => set('tracksTime', v)} />
        </section>

        <section className="card form">
          <label className="field">
            <span>Notiz</span>
            <textarea
              className="input"
              rows={3}
              value={draft.note}
              onChange={(e) => set('note', e.target.value)}
              placeholder="z. B. Sitzhöhe 4, Griff eng"
            />
            <small className="muted">Wird beim Training immer angezeigt.</small>
          </label>
        </section>

        <section className="card form">
          <Toggle
            label="Graph anzeigen"
            hint="Ausschalten z. B. für Dehn- oder Aufwärmübungen"
            checked={draft.showChart}
            onChange={(v) => set('showChart', v)}
          />
        </section>

        {error && <p className="error">{error}</p>}

        <button className="btn-primary" onClick={save}>
          {isNew ? 'Übung anlegen' : 'Speichern'}
        </button>

        {!isNew && (
          <div className="stack-tight">
            <button className="btn-secondary" onClick={toggleArchive}>
              {draft.archived ? 'Aus dem Archiv holen' : 'Archivieren'}
            </button>
            <button className="btn-secondary danger" onClick={remove}>
              Löschen
            </button>
          </div>
        )}
      </div>
    </Screen>
  )
}
