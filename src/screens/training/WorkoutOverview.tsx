import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { formatDateLong, formatDateShort, formatSet, pickLastSession } from '../../logic'
import { getExerciseSessions, getLastTemplateNote, getSets, setWorkoutDate, setWorkoutNote } from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { Chevron } from '../../components/ExerciseBrowser'

interface Props {
  workoutId: string
  onOpenExercise: (workoutExerciseId: string) => void
  onAddExercise: () => void
  /** Zurück-Pfeil oben links: schließt das Training (ein leeres wird dabei gelöscht). */
  onDone: () => void
  /** Beschriftung des Zurück-Pfeils (Standard: „Training“). */
  backLabel?: string
}

/**
 * Übersicht eines Trainings: Datum, Fortschritt, Übungen mit den heutigen Sätzen
 * (noch nicht begonnene Übungen zeigen das letzte Mal).
 */
export function WorkoutOverview({ workoutId, onOpenExercise, onAddExercise, onDone, backLabel = 'Training' }: Props) {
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
    // Notiz vom letzten Training mit derselben Vorlage – als Hinweis oben
    const lastNote = await getLastTemplateNote(workout)
    return { workout, templateName: template?.name, items, lastNote }
  }, [workoutId])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Training" onBack={onDone} backLabel={backLabel}>
        <p className="empty muted">Dieses Training gibt es nicht mehr.</p>
      </Screen>
    )
  }

  const { workout, items, templateName, lastNote } = data
  const done = items.filter((i) => i.work.length > 0).length
  const setCount = items.reduce((n, i) => n + i.work.length, 0)

  return (
    <Screen title={templateName ?? 'Training'} onBack={onDone} backLabel={backLabel}>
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

        {lastNote && (
          <div className="last-note">
            <small>Letztes Mal · {formatDateShort(lastNote.date)}</small>
            <p>{lastNote.note}</p>
          </div>
        )}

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

        <WorkoutNote key={workout.id} workoutId={workout.id} initial={workout.note ?? ''} />
      </div>
    </Screen>
  )
}

/**
 * Notiz zum ganzen Training. Ohne Notiz nur ein dezenter Knopf; einmal geöffnet (oder wenn es
 * schon eine gibt) ein Textfeld, das bei jeder Änderung speichert.
 */
function WorkoutNote({ workoutId, initial }: { workoutId: string; initial: string }) {
  const [open, setOpen] = useState(initial !== '')
  const [text, setText] = useState(initial)

  if (!open) {
    return (
      <button className="text-btn note-add" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 3.5h9l4 4V20.5H6zM9 12h7M9 16h5" /></svg>
        Notiz zum Training
      </button>
    )
  }
  return (
    <label className="field">
      <span>Notiz zum Training</span>
      <textarea
        className="input"
        rows={2}
        autoFocus={initial === ''}
        value={text}
        placeholder="z. B. wenig geschlafen, Schulter gezwickt"
        onChange={(e) => {
          setText(e.target.value)
          void setWorkoutNote(workoutId, e.target.value)
        }}
      />
    </label>
  )
}
