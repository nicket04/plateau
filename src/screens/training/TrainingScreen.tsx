import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Template } from '../../db'
import { formatDateLong, todayISO } from '../../logic'
import { createWorkout, deleteWorkoutIfEmpty, getActiveView, setActiveView } from '../../workoutStore'
import { startWorkoutFromTemplate } from '../../templateStore'
import { compareByName } from '../../exercise'
import { formatBackupAge, getLastBackupAt, needsBackupReminder } from '../../backup'
import { Screen } from '../../components/Screen'
import { directionFor, navigate } from '../../nav'
import { weekDays } from '../../home'
import { Chevron } from '../../components/ExerciseBrowser'
import { WorkoutEditor } from './WorkoutEditor'
import { TemplateEditor } from './TemplateEditor'

type View =
  | { name: 'loading' }
  | { name: 'home' }
  | { name: 'workout'; workoutId: string; initialEntry?: string }
  /** Vorlage bearbeiten; id 'new' = neue Vorlage */
  | { name: 'templateEdit'; id: string }

/** Training-Tab: Startseite (mit Vorlagen) → Übersicht eines Trainings → Eingabe pro Übung. */
export function TrainingScreen({ onOpenBackup }: { onOpenBackup: () => void }) {
  const [view, setViewState] = useState<View>({ name: 'loading' })
  const templates = useLiveQuery(() => db.templates.toArray().then((ts) => ts.sort(compareByName)), [])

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

  const depth = (v: View) => ({ loading: 0, home: 0, workout: 1, templateEdit: 1 })[v.name]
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
          templates={templates}
          onEditTemplate={(id) => go({ name: 'templateEdit', id })}
          onNewTemplate={() => go({ name: 'templateEdit', id: 'new' })}
        />
      )
    case 'templateEdit': {
      const existing = templates?.find((t) => t.id === view.id)
      if (view.id !== 'new' && !existing) return null
      return (
        <TemplateEditor
          key={view.id}
          template={existing}
          onClose={() => go({ name: 'home' })}
        />
      )
    }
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
  templates: Template[] | undefined
  /** Vorlage im Editor öffnen (im Bearbeiten-Modus der Startseite). */
  onEditTemplate: (id: string) => void
  onNewTemplate: () => void
}

function Home(props: HomeProps) {
  const { onStartFree, onStartTemplate, onContinue, onOpenBackup, templates, onEditTemplate, onNewTemplate } = props
  // Bearbeiten-Modus: Antippen einer Vorlage öffnet den Editor statt das Training zu starten.
  const [editing, setEditing] = useState(false)
  const today = todayISO()
  const backup = useLiveQuery(async () => {
    const last = await getLastBackupAt()
    return { last, remind: needsBackupReminder(last, await db.workouts.count()) }
  }, [])
  const todays = useLiveQuery(async () => {
    const ws = await db.workouts.where('date').equals(today).sortBy('createdAt')
    return Promise.all(
      ws.map(async (w) => {
        const weIds = (await db.workoutExercises.where('workoutId').equals(w.id).primaryKeys()) as string[]
        const sets = weIds.length ? await db.sets.where('workoutExerciseId').anyOf(weIds).toArray() : []
        const work = sets.filter((s) => !s.isWarmup)
        return {
          workout: w,
          exerciseCount: weIds.length,
          doneCount: new Set(work.map((s) => s.workoutExerciseId)).size,
          setCount: work.length,
          templateName: w.templateId ? (await db.templates.get(w.templateId))?.name : undefined,
        }
      }),
    )
  }, [today])

  return (
    <Screen title="Training" eyebrow={formatDateLong(today)}>
      <div className="stack">
        <WeekStrip today={today} />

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

        {todays?.map(({ workout, exerciseCount, doneCount, setCount, templateName }) => (
          <section key={workout.id} className="card hero" aria-label="Heutiges Training">
            <div className="hero-text">
              <span className="hero-label">Heute</span>
              <h2 className="hero-title">{templateName ?? 'Freies Training'}</h2>
              <span className="hero-meta">
                {exerciseCount === 0
                  ? 'noch keine Übungen'
                  : `${doneCount} von ${exerciseCount} ${exerciseCount === 1 ? 'Übung' : 'Übungen'} · ${setCount} ${setCount === 1 ? 'Satz' : 'Sätze'}`}
              </span>
            </div>
            {exerciseCount > 0 && (
              <div className="progress" aria-hidden>
                <span style={{ width: `${Math.round((doneCount / exerciseCount) * 100)}%` }} />
              </div>
            )}
            <button className="btn-primary" onClick={() => onContinue(workout.id)}>
              Fortsetzen
              <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </section>
        ))}

        {templates && (
          <>
            <div className="section-head">
              <h2 className="section-title">Vorlagen</h2>
              {templates.length > 0 ? (
                <button className={editing ? 'text-btn strong' : 'text-btn'} onClick={() => setEditing(!editing)}>
                  {editing ? 'Fertig' : 'Bearbeiten'}
                </button>
              ) : (
                <button className="text-btn" onClick={onNewTemplate}>
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                  Neue Vorlage
                </button>
              )}
            </div>
            {templates.length === 0 && (
              <p className="muted hint group-hint">
                Mit Vorlagen startest du ein Training mit festen Übungen, z. B. „Push“ oder „Beine“.
              </p>
            )}
            <div className="template-grid">
              {templates.map((t) => (
                <button
                  key={t.id}
                  className={editing ? 'template-tile editing' : 'template-tile'}
                  onClick={() => (editing ? onEditTemplate(t.id) : onStartTemplate(t.id))}
                  aria-label={editing ? `${t.name} bearbeiten` : `${t.name} starten`}
                >
                  <span className="tile-text">
                    <span className="name">{t.name}</span>
                    <small>
                      {t.exerciseIds.length} {t.exerciseIds.length === 1 ? 'Übung' : 'Übungen'}
                    </small>
                  </span>
                  <span className="tile-icon" aria-hidden>
                    {editing ? (
                      <svg viewBox="0 0 24 24" className="pencil"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" /></svg>
                    )}
                  </span>
                </button>
              ))}
              <button className="free-card" onClick={editing ? onNewTemplate : onStartFree}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                {editing ? 'Neue Vorlage' : 'Freies Training'}
              </button>
            </div>
          </>
        )}
      </div>
    </Screen>
  )
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

/** Diese Woche auf einen Blick: Tage mit Training sind gefüllt, heute ist umrandet. */
function WeekStrip({ today }: { today: string }) {
  const week = useLiveQuery(async () => {
    const days = weekDays(today)
    const workouts = await db.workouts.where('date').between(days[0], days[6], true, true).toArray()
    const perWorkout = await Promise.all(
      workouts.map(async (w) => {
        const weIds = (await db.workoutExercises.where('workoutId').equals(w.id).primaryKeys()) as string[]
        const sets = weIds.length ? await db.sets.where('workoutExerciseId').anyOf(weIds).toArray() : []
        return { date: w.date, workSets: sets.filter((s) => !s.isWarmup).length }
      }),
    )
    const done = perWorkout.filter((w) => w.workSets > 0)
    return {
      days,
      trained: new Set(done.map((w) => w.date)),
      sessions: done.length,
      sets: done.reduce((sum, w) => sum + w.workSets, 0),
    }
  }, [today])

  if (!week) return null
  return (
    <section className="card week" aria-label="Diese Woche">
      <div className="week-head">
        <h2>Diese Woche</h2>
        <span className="muted">
          {week.sessions === 0
            ? 'noch kein Training'
            : `${week.sessions} ${week.sessions === 1 ? 'Training' : 'Trainings'} · ${week.sets} ${week.sets === 1 ? 'Satz' : 'Sätze'}`}
        </span>
      </div>
      <ol className="week-days">
        {week.days.map((d, i) => {
          const trained = week.trained.has(d)
          const cls = ['week-day', trained && 'trained', d === today && 'today', d > today && 'future'].filter(Boolean).join(' ')
          return (
            <li key={d} className={cls} aria-label={`${WEEKDAYS_LONG[i]} ${Number(d.slice(8))}.${trained ? ', trainiert' : ''}`}>
              <span className="wd" aria-hidden>{WEEKDAYS[i]}</span>
              <span className="day" aria-hidden>{Number(d.slice(8))}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
