import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { addExerciseToWorkout, getRecentExerciseIds } from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { ExerciseBrowser } from '../../components/ExerciseBrowser'

interface Props {
  workoutId: string
  onBack: () => void
  onPicked: (workoutExerciseId: string) => void
  onCreateNew: () => void
}

export function ExercisePicker({ workoutId, onBack, onPicked, onCreateNew }: Props) {
  const exercises = useLiveQuery(() => db.exercises.filter((e) => !e.archived).toArray(), [])
  const inWorkout = useLiveQuery(
    async () => new Set((await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).map((we) => we.exerciseId)),
    [workoutId],
  )

  // Zuletzt trainierte Übungen oben – ohne die, die schon in diesem Training sind.
  const recent = useLiveQuery(async () => {
    const ids = await getRecentExerciseIds()
    const inThis = new Set((await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).map((we) => we.exerciseId))
    const found = await db.exercises.bulkGet(ids.filter((id) => !inThis.has(id)))
    return found.filter((e) => e && !e.archived).slice(0, 6) as NonNullable<(typeof found)[number]>[]
  }, [workoutId])

  return (
    <Screen
      title="Übung hinzufügen"
      onBack={onBack}
      backLabel="Training"
      action={
        <button className="header-btn icon" onClick={onCreateNew} aria-label="Neue Übung anlegen">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
        </button>
      }
    >
      <ExerciseBrowser
        exercises={exercises}
        recent={recent}
        onPick={async (e) => onPicked(await addExerciseToWorkout(workoutId, e.id))}
        badge={(e) =>
          inWorkout?.has(e.id) ? (
            <svg className="check" viewBox="0 0 24 24" aria-label="schon im Training"><path d="M5 12l5 5 9-10" /></svg>
          ) : undefined
        }
      />
      <button className="btn-secondary" onClick={onCreateNew}>
        Neue Übung anlegen
      </button>
    </Screen>
  )
}
