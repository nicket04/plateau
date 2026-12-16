import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { formatDateLong, formatDateShort, formatSet } from '../../logic'
import { deleteWorkout } from '../../workoutStore'
import { Screen } from '../../components/Screen'

interface Props {
  workoutId: string
  onBack: () => void
  /** Bearbeiten öffnen – optional direkt bei einer Übung. */
  onEdit: (workoutExerciseId?: string) => void
}

/** Alle Übungen und Sätze eines vergangenen Trainings (nur lesen). */
export function WorkoutDetail({ workoutId, onBack, onEdit }: Props) {
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('order')
    const [exercises, sets] = await Promise.all([
      db.exercises.bulkGet(wes.map((we) => we.exerciseId)),
      db.sets.where('workoutExerciseId').anyOf(wes.map((we) => we.id)).toArray(),
    ])
    const template = workout.templateId ? await db.templates.get(workout.templateId) : undefined
    return {
      workout,
      templateName: template?.name,
      items: wes.map((we, i) => ({
        we,
        exercise: exercises[i],
        sets: sets.filter((s) => s.workoutExerciseId === we.id).sort((a, b) => a.order - b.order),
      })),
    }
  }, [workoutId])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Training" onBack={onBack} backLabel="Verlauf">
        <p className="empty muted">Dieses Training gibt es nicht mehr.</p>
      </Screen>
    )
  }

  const { workout, items, templateName } = data

  async function remove() {
    const what = `das Training vom ${formatDateShort(workout.date)} mit ${items.length} ${items.length === 1 ? 'Übung' : 'Übungen'}`
    if (!confirm(`Willst du ${what} löschen? Das lässt sich nicht rückgängig machen.`)) return
    await deleteWorkout(workout.id)
    onBack()
  }

  return (
    <Screen title={templateName ?? 'Training'} onBack={onBack} backLabel="Verlauf">
      <div className="stack">
        <p className="muted subtitle">{formatDateLong(workout.date)}</p>
        {workout.note?.trim() && <p className="exercise-note static">{workout.note}</p>}

        {items.length === 0 && <p className="muted center">Keine Übungen eingetragen.</p>}

        {items.map(({ we, exercise, sets }) => {
          let workNo = 0
          return (
            <button key={we.id} className="card detail-card" onClick={() => onEdit(we.id)}>
              <h3>{exercise?.name ?? 'Gelöschte Übung'}</h3>
              {sets.length === 0 ? (
                <p className="muted">übersprungen</p>
              ) : (
                <ol className="detail-sets">
                  {sets.map((s) => (
                    <li key={s.id} className={s.isWarmup ? 'warmup' : ''}>
                      <span className="detail-no">{s.isWarmup ? 'W' : ++workNo}</span>
                      {exercise ? formatSet(exercise, s) : '–'}
                    </li>
                  ))}
                </ol>
              )}
              {we.note && <p className="detail-note">{we.note}</p>}
            </button>
          )
        })}

        <button className="btn-primary btn-large" onClick={() => onEdit()}>
          Bearbeiten
        </button>
        <button className="btn-secondary danger" onClick={remove}>
          Training löschen
        </button>
      </div>
    </Screen>
  )
}
