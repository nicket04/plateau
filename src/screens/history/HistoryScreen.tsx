import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { compareWorkoutsNewestFirst, countWorkSets, formatDateWeekday, formatMonth, groupByMonth } from '../../logic'
import { deleteWorkoutIfEmpty } from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { directionFor, navigate } from '../../nav'
import { Chevron } from '../../components/ExerciseBrowser'
import { WorkoutDetail } from './WorkoutDetail'
import { WorkoutEditor } from '../training/WorkoutEditor'

type View =
  | { name: 'list' }
  | { name: 'detail'; workoutId: string }
  | { name: 'edit'; workoutId: string; initialEntry?: string }

/** Verlauf-Tab: Liste aller Trainings → Details → Bearbeiten. */
export function HistoryScreen() {
  const [view, setView] = useState<View>({ name: 'list' })

  // Scroll-Position der Liste merken.
  const scrollY = useRef(0)
  const depth = (v: View) => ({ list: 0, detail: 1, edit: 2 })[v.name]
  function go(next: View) {
    if (view.name === 'list') scrollY.current = window.scrollY
    navigate(directionFor(depth(view), depth(next)), () => {
      setView(next)
      if (next.name !== 'list') window.scrollTo(0, 0)
    })
  }
  useLayoutEffect(() => {
    if (view.name === 'list') window.scrollTo(0, scrollY.current)
  }, [view.name])

  switch (view.name) {
    case 'list':
      return <HistoryList onOpen={(id) => go({ name: 'detail', workoutId: id })} />
    case 'detail':
      return (
        <WorkoutDetail
          workoutId={view.workoutId}
          onBack={() => go({ name: 'list' })}
          onEdit={(weId) => go({ name: 'edit', workoutId: view.workoutId, initialEntry: weId })}
        />
      )
    case 'edit':
      return (
        <WorkoutEditor
          workoutId={view.workoutId}
          initialEntry={view.initialEntry}
          onBack={() => go({ name: 'detail', workoutId: view.workoutId })}
          backLabel="Details"
          onDone={async () => {
            await deleteWorkoutIfEmpty(view.workoutId)
            const stillThere = await db.workouts.get(view.workoutId)
            go(stillThere ? { name: 'detail', workoutId: view.workoutId } : { name: 'list' })
          }}
        />
      )
  }
}

function HistoryList({ onOpen }: { onOpen: (workoutId: string) => void }) {
  const data = useLiveQuery(async () => {
    const [workouts, wes, exercises, sets, templates] = await Promise.all([
      db.workouts.toArray(),
      db.workoutExercises.toArray(),
      db.exercises.toArray(),
      db.sets.toArray(),
      db.templates.toArray(),
    ])
    const templateName = new Map(templates.map((t) => [t.id, t.name]))
    const exName = new Map(exercises.map((e) => [e.id, e.name]))
    return workouts.sort(compareWorkoutsNewestFirst).map((w) => {
      const own = wes.filter((we) => we.workoutId === w.id).sort((a, b) => a.order - b.order)
      const ownIds = new Set(own.map((we) => we.id))
      return {
        workout: w,
        names: own.map((we) => exName.get(we.exerciseId) ?? 'Gelöschte Übung'),
        templateName: w.templateId ? templateName.get(w.templateId) : undefined,
        workSets: countWorkSets(sets.filter((s) => ownIds.has(s.workoutExerciseId))),
      }
    })
  }, [])

  return (
    <Screen title="Verlauf">
      {data && data.length === 0 && (
        <p className="placeholder">Noch keine Trainings. Starte dein erstes im Tab „Training“.</p>
      )}
      {data &&
        groupByMonth(data, (d) => d.workout.date).map((g) => (
          <section key={g.month} className="list-group">
            <h2>{formatMonth(g.month + '-01')}</h2>
            <ul className="list">
              {g.items.map(({ workout, names, workSets, templateName }) => (
                <li key={workout.id}>
                  <button className="list-item" onClick={() => onOpen(workout.id)}>
                    <span className="list-item-main">
                      <span>
                        {formatDateWeekday(workout.date)}
                        {templateName && <span className="muted"> · {templateName}</span>}
                      </span>
                      <small className="muted">{names.length ? names.join(', ') : 'keine Übungen'}</small>
                    </span>
                    <span className="muted nowrap">
                      {workSets} {workSets === 1 ? 'Satz' : 'Sätze'}
                    </span>
                    <Chevron />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </Screen>
  )
}
