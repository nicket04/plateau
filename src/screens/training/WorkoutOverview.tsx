import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { formatDateLong, formatSet, pickLastSession } from '../../logic'
import { getExerciseSessions, getSets, setWorkoutDate } from '../../workoutStore'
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

/**
 * Übersicht eines Trainings: Datum, Fortschritt, Übungen mit den heutigen Sätzen
 * (noch nicht begonnene Übungen zeigen das letzte Mal).
 */
export function WorkoutOverview({ workoutId, onOpenExercise, onAddExercise, onDone, onBack, backLabel }: Props) {
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const wes = (await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).sort(
      (a, b) => a.order - b.order,
    )
    const template = workout.templateId ? await db.templates.get(workout.templateId) : undefined
    const items = await Promise.all(
      wes.map(async (we) => {
        const [exercise, sets] = await Promise.all([db.exercises.get(we.exerciseId), getSets(we.id)])
        const work = sets.filter((s) => !s.isWarmup)
        // Noch nichts gemacht → zur Orientierung das letzte Mal zeigen
        const last = exercise && sets.length === 0
          ? pickLastSession(await getExerciseSessions(exercise.id), workout)
          : null
        return { we, exercise, sets, work, last }
      }),
    )
    return { workout, templateName: template?.name, items }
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
  const done = items.filter((i) => i.work.length > 0).length
  const setCount = items.reduce((n, i) => n + i.work.length, 0)
  // Im Verlauf wird ein abgeschlossenes Training nur bearbeitet – dort heißt es „Fertig“.
  const doneLabel = onBack ? 'Fertig' : 'Training beenden'

  return (
    <Screen title={templateName ?? 'Training'} onBack={onBack} backLabel={backLabel} fill>
      <div className="stack">
        <label className="date-inline">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M5.5 5h13a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.5 10h17M8 3v4M16 3v4" />
          </svg>
          {formatDateLong(workout.date)}
          <input
            type="date"
            aria-label="Datum ändern"
            value={workout.date}
            onChange={(e) => e.target.value && setWorkoutDate(workout.id, e.target.value)}
          />
        </label>

        {items.length > 0 && (
          <div className="progress-row">
            <div className="progress-top">
              <strong>
                {done} von {items.length} {items.length === 1 ? 'Übung' : 'Übungen'}
              </strong>
              <span className="muted">
                {setCount} {setCount === 1 ? 'Satz' : 'Sätze'}
              </span>
            </div>
            <div className="progress" aria-hidden>
              <span style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
            </div>
          </div>
        )}

        <ul className="list">
          {items.map(({ we, exercise, sets, work, last }) => {
            const warmup = sets.length - work.length
            let sub: string
            if (!exercise) sub = ''
            else if (work.length > 0) {
              sub = work.map((s) => formatSet(exercise, s)).join(' · ') + (warmup > 0 ? ` · ${warmup} Aufwärmen` : '')
            } else if (warmup > 0) sub = `${warmup} Aufwärmen`
            else if (last) sub = `Letztes Mal ${last.sets.filter((s) => !s.isWarmup).map((s) => formatSet(exercise, s)).join(' · ')}`
            else sub = 'noch keine Sätze'
            return (
              <li key={we.id}>
                <button className="list-item" onClick={() => onOpenExercise(we.id)}>
                  <span className={work.length > 0 ? 'count-badge done' : 'count-badge'}>{work.length}</span>
                  <span className="list-item-main">
                    <span>{exercise?.name ?? 'Gelöschte Übung'}</span>
                    {sub && <small className="muted sets-line">{sub}</small>}
                  </span>
                  <Chevron />
                </button>
              </li>
            )
          })}
          <li>
            <button className="list-item add-row" onClick={onAddExercise}>
              <span className="add-icon">
                <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
              </span>
              Übung hinzufügen
            </button>
          </li>
        </ul>

        {items.length === 0 && <p className="muted center">Noch keine Übungen. Füge die erste hinzu.</p>}

        <div className="push-bottom">
          {items.length > 0 ? (
            <button className="btn-primary btn-large" onClick={onDone}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              {doneLabel}
            </button>
          ) : (
            <button className="btn-secondary" onClick={onDone}>
              Abbrechen
            </button>
          )}
        </div>
      </div>
    </Screen>
  )
}
