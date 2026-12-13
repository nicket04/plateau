import { useState } from 'react'
import { addExerciseToWorkout } from '../../workoutStore'
import { WorkoutOverview } from './WorkoutOverview'
import { ExerciseEntry } from './ExerciseEntry'
import { ExercisePicker } from './ExercisePicker'
import { ExerciseEditor } from '../ExerciseEditor'
import { directionFor, navigate, type NavDirection } from '../../nav'

type Sub =
  | { name: 'overview' }
  | { name: 'entry'; weId: string }
  | { name: 'picker' }
  | { name: 'newExercise' }

interface Props {
  workoutId: string
  /** Direkt bei dieser Übung starten (z. B. nach einem Neustart der App). */
  initialEntry?: string
  onDone: () => void
  /** Zurück-Pfeil in der Übersicht (z. B. "Details" im Verlauf). */
  onBack?: () => void
  backLabel?: string
  /** Meldet, welche Übung gerade offen ist (undefined = Übersicht). */
  onViewChange?: (workoutExerciseId: string | undefined) => void
}

/**
 * Ein Training bearbeiten: Übersicht → Übung → Sätze, plus Übung hinzufügen.
 * Wird im Training-Tab und im Verlauf verwendet.
 */
export function WorkoutEditor({ workoutId, initialEntry, onDone, onBack, backLabel, onViewChange }: Props) {
  const [sub, setSub] = useState<Sub>(initialEntry ? { name: 'entry', weId: initialEntry } : { name: 'overview' })

  const depth = (s: Sub) => ({ overview: 0, entry: 1, picker: 1, newExercise: 2 })[s.name]
  function go(next: Sub, direction: NavDirection = directionFor(depth(sub), depth(next))) {
    navigate(direction, () => {
      setSub(next)
      window.scrollTo(0, 0)
    })
    if (next.name === 'overview') onViewChange?.(undefined)
    if (next.name === 'entry') onViewChange?.(next.weId)
  }

  switch (sub.name) {
    case 'overview':
      return (
        <WorkoutOverview
          workoutId={workoutId}
          onOpenExercise={(weId) => go({ name: 'entry', weId })}
          onAddExercise={() => go({ name: 'picker' })}
          onDone={onDone}
          onBack={onBack}
          backLabel={backLabel}
        />
      )
    case 'entry':
      return (
        <ExerciseEntry
          key={sub.weId}
          workoutExerciseId={sub.weId}
          onBack={() => go({ name: 'overview' })}
          onOpen={(weId, direction) => go({ name: 'entry', weId }, direction ?? 'forward')}
        />
      )
    case 'picker':
      return (
        <ExercisePicker
          workoutId={workoutId}
          onBack={() => go({ name: 'overview' })}
          onPicked={(weId) => go({ name: 'entry', weId })}
          onCreateNew={() => go({ name: 'newExercise' })}
        />
      )
    case 'newExercise':
      return (
        <ExerciseEditor
          defaultCategory="Brust"
          onClose={async (saved) => {
            if (!saved) return go({ name: 'picker' })
            go({ name: 'entry', weId: await addExerciseToWorkout(workoutId, saved.id) }, 'forward')
          }}
        />
      )
  }
}
