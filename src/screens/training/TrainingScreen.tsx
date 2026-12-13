import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { formatDateLong, todayISO } from '../../logic'
import { createWorkout, deleteWorkoutIfEmpty, getActiveView, setActiveView } from '../../workoutStore'
import { startWorkoutFromTemplate } from '../../templateStore'
import { compareByName } from '../../exercise'
import { formatBackupAge, getLastBackupAt, needsBackupReminder } from '../../backup'
import { Screen } from '../../components/Screen'
import { directionFor, navigate } from '../../nav'
import { Chevron } from '../../components/ExerciseBrowser'
import { WorkoutEditor } from './WorkoutEditor'

type View =
  | { name: 'loading' }
  | { name: 'home' }
  | { name: 'workout'; workoutId: string; initialEntry?: string }

/** Training-Tab: Startseite → Übersicht eines Trainings → Eingabe pro Übung. */
export function TrainingScreen({ onOpenBackup }: { onOpenBackup: () => void }) {
  const [view, setViewState] = useState<View>({ name: 'loading' })

  // Beim Öffnen dort weitermachen, wo man zuletzt war (falls ein Training offen ist).
  useEffect(() => {
    getActiveView().then(async (active) => {
      if (active && (await db.workouts.get(active.workoutId))) {
        setViewState({ name: 'workout', workoutId: active.workoutId, initialEntry: active.workoutExerciseId })
      } else {
        setViewState({ name: 'home' })
      }
    })
  }, [])

  const depth = (v: View) => (v.name === 'workout' ? 1 : 0)
  function go(v: View) {
    navigate(directionFor(depth(view), depth(v)), () => {
      setViewState(v)
      window.scrollTo(0, 0)
    })
    if (v.name === 'workout') void setActiveView({ workoutId: v.workoutId })
  }

  async function startFree() {
    const id = await createWorkout()
    go({ name: 'workout', workoutId: id })
  }

  async function startFromTemplate(templateId: string) {
    const id = await startWorkoutFromTemplate(templateId)
    go({ name: 'workout', workoutId: id })
  }

  async function finish(workoutId: string) {
    await setActiveView(undefined)
    await deleteWorkoutIfEmpty(workoutId)
    go({ name: 'home' })
  }

  switch (view.name) {
    case 'loading':
      return null
    case 'home':
      return (
        <Home
          onStartFree={startFree}
          onOpenBackup={onOpenBackup}
          onStartTemplate={startFromTemplate}
          onContinue={(id) => go({ name: 'workout', workoutId: id })}
        />
      )
    case 'workout':
      return (
        <WorkoutEditor
          key={view.workoutId}
          workoutId={view.workoutId}
          initialEntry={view.initialEntry}
          onDone={() => finish(view.workoutId)}
          onViewChange={(weId) => void setActiveView({ workoutId: view.workoutId, workoutExerciseId: weId })}
        />
      )
  }
}

interface HomeProps {
  onStartFree: () => void
  onStartTemplate: (templateId: string) => void
  onContinue: (workoutId: string) => void
  onOpenBackup: () => void
}

function Home({ onStartFree, onStartTemplate, onContinue, onOpenBackup }: HomeProps) {
  const today = todayISO()
  const backup = useLiveQuery(async () => {
    const last = await getLastBackupAt()
    return { last, remind: needsBackupReminder(last, await db.workouts.count()) }
  }, [])
  const templates = useLiveQuery(() => db.templates.toArray().then((ts) => ts.sort(compareByName)), [])
  const todays = useLiveQuery(async () => {
    const ws = await db.workouts.where('date').equals(today).sortBy('createdAt')
    return Promise.all(
      ws.map(async (w) => ({
        workout: w,
        exerciseCount: await db.workoutExercises.where('workoutId').equals(w.id).count(),
        templateName: w.templateId ? (await db.templates.get(w.templateId))?.name : undefined,
      })),
    )
  }, [today])

  return (
    <Screen title="Training">
      <div className="stack">
        <p className="muted subtitle">{formatDateLong(today)}</p>

        {backup?.remind && (
          <button className="reminder" onClick={onOpenBackup}>
            <span className="dot" />
            <span className="list-item-main">
              <span>Zeit für ein Backup</span>
              <small className="muted">Letztes Backup: {formatBackupAge(backup.last)}</small>
            </span>
            <Chevron />
          </button>
        )}

        {todays && todays.length > 0 && (
          <section className="list-group">
            <h2>Heute</h2>
            <ul className="list">
              {todays.map(({ workout, exerciseCount, templateName }) => (
                <li key={workout.id}>
                  <button className="list-item" onClick={() => onContinue(workout.id)}>
                    <span className="list-item-main">
                      <span>{templateName ? `${templateName} fortsetzen` : 'Training fortsetzen'}</span>
                      <small className="muted">
                        {exerciseCount} {exerciseCount === 1 ? 'Übung' : 'Übungen'}
                      </small>
                    </span>
                    <Chevron />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {templates && templates.length > 0 && (
          <section className="list-group">
            <h2>Aus Vorlage starten</h2>
            <ul className="list">
              {templates.map((t) => (
                <li key={t.id}>
                  <button className="list-item" onClick={() => onStartTemplate(t.id)}>
                    <span className="list-item-main">
                      <span>{t.name}</span>
                      <small className="muted">
                        {t.exerciseIds.length} {t.exerciseIds.length === 1 ? 'Übung' : 'Übungen'}
                      </small>
                    </span>
                    <span className="start-tag">Start</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <button className={templates?.length ? 'btn-secondary' : 'btn-primary btn-large'} onClick={onStartFree}>
          Freies Training starten
        </button>
        {templates?.length === 0 && (
          <p className="muted hint">Vorlagen wie „Push“ oder „Beine“ legst du unter Mehr → Vorlagen an.</p>
        )}
      </div>
    </Screen>
  )
}
