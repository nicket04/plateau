import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { countWorkSets } from '../../logic'
import { setWorkoutDate } from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { Chevron } from '../../components/ExerciseBrowser'

interface Props {
  workoutId: string
  onOpenExercise: (workoutExerciseId: string) => void
  onAddExercise: () => void
  onDone: () => void
  /** Optional: Zurück-Pfeil oben (z. B. aus dem Verlauf). */
  onBack?: () => void
  backLabel?: string
}

/** Übersicht eines Trainings: Datum, Übungen mit Anzahl erledigter Arbeitssätze. */
export function WorkoutOverview({ workoutId, onOpenExercise, onAddExercise, onDone, onBack, backLabel }: Props) {
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const wes = (await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).sort(
      (a, b) => a.order - b.order,
    )
    const exercises = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const sets = await db.sets.where('workoutExerciseId').anyOf(wes.map((we) => we.id)).toArray()
    const template = workout.templateId ? await db.templates.get(workout.templateId) : undefined
    return {
      workout,
      templateName: template?.name,
      items: wes.map((we, i) => {
        const own = sets.filter((s) => s.workoutExerciseId === we.id)
        return { we, exercise: exercises[i], work: countWorkSets(own), warmup: own.length - countWorkSets(own) }
      }),
    }
  }, [workoutId])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Training" onBack={onBack ?? onDone} backLabel={backLabel}>
        <p className="empty muted">Dieses Training gibt es nicht mehr.</p>
      </Screen>
    )
  }

  const { workout, items, templateName } = data

  return (
    <Screen title={templateName ?? 'Training'} onBack={onBack} backLabel={backLabel}>
      <div className="stack">
        <label className="card date-row">
          <span>Datum</span>
          <input
            type="date"
            className="input date"
            value={workout.date}
            onChange={(e) => setWorkoutDate(workout.id, e.target.value)}
          />
        </label>

        {items.length > 0 && (
          <ul className="list">
            {items.map(({ we, exercise, work, warmup }) => (
              <li key={we.id}>
                <button className="list-item" onClick={() => onOpenExercise(we.id)}>
                  <span className={work > 0 ? 'count-badge done' : 'count-badge'}>{work}</span>
                  <span className="list-item-main">
                    <span>{exercise?.name ?? 'Gelöschte Übung'}</span>
                    <small className="muted">
                      {work === 0 && warmup === 0
                        ? 'noch keine Sätze'
                        : `${work} ${work === 1 ? 'Arbeitssatz' : 'Arbeitssätze'}` +
                          (warmup > 0 ? ` · ${warmup} Aufwärmen` : '')}
                    </small>
                  </span>
                  <Chevron />
                </button>
              </li>
            ))}
          </ul>
        )}

        {items.length === 0 && <p className="muted center">Noch keine Übungen. Füge die erste hinzu.</p>}

        <button className={items.length === 0 ? 'btn-primary btn-large' : 'btn-secondary'} onClick={onAddExercise}>
          + Übung hinzufügen
        </button>

        {items.length > 0 && (
          <button className="btn-primary btn-large" onClick={onDone}>
            Fertig
          </button>
        )}
        {items.length === 0 && (
          <button className="btn-secondary" onClick={onDone}>
            Abbrechen
          </button>
        )}
      </div>
    </Screen>
  )
}
