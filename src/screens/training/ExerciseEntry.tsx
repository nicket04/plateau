import { Fragment, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise, type WorkoutSet } from '../../db'
import { formatDateShort, formatSet } from '../../logic'
import {
  addSet, deleteSet, getLastSession, getSets, removeWorkoutExercise, setWorkoutExerciseNote, updateSet,
} from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { DurationField, NumberField } from '../../components/NumberField'
import { Chevron } from '../../components/ExerciseBrowser'

interface Props {
  workoutExerciseId: string
  onBack: () => void
  /** Zu einer anderen Übung desselben Trainings wechseln ("Nächste Übung"). */
  onOpen: (workoutExerciseId: string) => void
}

/** Eingabe für eine Übung im Training: Notiz, "Letztes Mal", heutige Sätze. */
export function ExerciseEntry({ workoutExerciseId, onBack, onOpen }: Props) {
  const data = useLiveQuery(async () => {
    const we = await db.workoutExercises.get(workoutExerciseId)
    if (!we) return null
    const [exercise, workout, sets, siblings] = await Promise.all([
      db.exercises.get(we.exerciseId),
      db.workouts.get(we.workoutId),
      getSets(we.id),
      db.workoutExercises.where('workoutId').equals(we.workoutId).sortBy('order'),
    ])
    if (!exercise || !workout) return null
    const last = await getLastSession(exercise.id, workout)
    const idx = siblings.findIndex((s) => s.id === we.id)
    const next = siblings[idx + 1]
    const nextExercise = next ? await db.exercises.get(next.exerciseId) : undefined
    return { we, exercise, sets, last, next: next && { id: next.id, name: nextExercise?.name ?? 'Nächste Übung' } }
  }, [workoutExerciseId])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Übung" onBack={onBack} backLabel="Übersicht">
        <p className="empty muted">Diese Übung ist nicht mehr im Training.</p>
      </Screen>
    )
  }

  const { we, exercise, sets, last, next } = data
  let workNo = 0

  async function remove() {
    if (sets.length > 0 && !confirm(`„${exercise.name}“ mit ${sets.length} Sätzen aus diesem Training entfernen?`)) return
    await removeWorkoutExercise(we.id)
    onBack()
  }

  return (
    <Screen title={exercise.name} onBack={onBack} backLabel="Übersicht">
      <div className="stack">
        <ExerciseNote exercise={exercise} />

        <section className="card last-time">
          <h2>Letztes Mal{last && ` · ${formatDateShort(last.workout.date)}`}</h2>
          {last ? (
            <p className="last-sets">
              {last.sets.map((s, i) => (
                <Fragment key={s.id}>
                  <span className={s.isWarmup ? 'warmup' : ''}>
                    {s.isWarmup && <b className="w-tag">W</b>}
                    {formatSet(exercise, s)}
                    {i < last.sets.length - 1 && ','}
                  </span>
                  {i < last.sets.length - 1 && ' '}
                </Fragment>
              ))}
            </p>
          ) : (
            <p className="muted">Noch keine frühere Einheit.</p>
          )}
        </section>

        <section className="sets">
          {sets.map((s) => {
            const label = s.isWarmup ? 'W' : String(++workNo)
            return <SetRow key={s.id} exercise={exercise} set={s} label={label} />
          })}
          <button className="btn-primary btn-large" onClick={() => addSet(we.id)}>
            + Satz
          </button>
          {sets.length > 0 && (
            <p className="hint muted">Tippe auf die Nummer, um einen Satz als Aufwärmsatz zu markieren.</p>
          )}
        </section>

        <TodayNote workoutExerciseId={we.id} initial={we.note ?? ''} />

        {next ? (
          <button className="next-btn" onClick={() => onOpen(next.id)}>
            <span className="list-item-main">
              <small>Nächste Übung</small>
              <span className="next-name">{next.name}</span>
            </span>
            <Chevron />
          </button>
        ) : (
          <button className="btn-secondary" onClick={onBack}>
            Zur Übersicht
          </button>
        )}
        <button className="btn-secondary danger" onClick={remove}>
          Aus Training entfernen
        </button>
      </div>
    </Screen>
  )
}

function SetRow({ exercise: ex, set: s, label }: { exercise: Exercise; set: WorkoutSet; label: string }) {
  const save = (patch: Parameters<typeof updateSet>[1]) => updateSet(s.id, patch)
  return (
    <div className={s.isWarmup ? 'set-row warmup' : 'set-row'}>
      <button
        className="set-no"
        onClick={() => save({ isWarmup: !s.isWarmup })}
        aria-label={s.isWarmup ? 'Aufwärmsatz – antippen für Arbeitssatz' : `Satz ${label} – antippen für Aufwärmsatz`}
      >
        {label}
      </button>
      <div className="set-fields">
        {ex.load === 'weight' && (
          <NumberField
            decimal
            label={ex.perDumbbell ? 'kg/Hantel' : 'kg'}
            value={s.weightKg}
            onCommit={(v) => save({ weightKg: v })}
          />
        )}
        {ex.load === 'level' && <NumberField label="Stufe" value={s.level} onCommit={(v) => save({ level: v })} />}
        {ex.tracksReps && <NumberField label="Wdh." value={s.reps} onCommit={(v) => save({ reps: v })} />}
        {ex.tracksTime && (
          <DurationField label="Zeit" value={s.durationSec} onCommit={(v) => save({ durationSec: v })} />
        )}
      </div>
      <button className="set-delete" onClick={() => deleteSet(s.id)} aria-label="Satz löschen">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}

/** Dauerhafte Notiz der Übung (z. B. Sitzhöhe) – immer sichtbar, antippen zum Bearbeiten. */
function ExerciseNote({ exercise }: { exercise: Exercise }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(exercise.note)

  if (editing) {
    return (
      <textarea
        className="input"
        rows={2}
        autoFocus
        value={text}
        placeholder="z. B. Sitzhöhe 4, Griff eng"
        onChange={(e) => setText(e.target.value)}
        onBlur={async () => {
          await db.exercises.update(exercise.id, { note: text.trim() })
          setEditing(false)
        }}
      />
    )
  }
  return exercise.note ? (
    <button className="exercise-note" onClick={() => setEditing(true)}>
      {exercise.note}
    </button>
  ) : (
    <button className="link-btn" onClick={() => setEditing(true)}>
      + Notiz zur Übung
    </button>
  )
}

/** Notiz nur für die heutige Einheit. Wird bei jeder Änderung gespeichert. */
function TodayNote({ workoutExerciseId, initial }: { workoutExerciseId: string; initial: string }) {
  const [text, setText] = useState(initial)
  return (
    <label className="field">
      <span>Notiz zu heute</span>
      <textarea
        className="input"
        rows={2}
        value={text}
        placeholder="optional"
        onChange={(e) => {
          setText(e.target.value)
          void setWorkoutExerciseNote(workoutExerciseId, e.target.value)
        }}
      />
    </label>
  )
}
