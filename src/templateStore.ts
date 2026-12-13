// Vorlagen (Trainingspläne) speichern und daraus Trainings starten.
import { db, newId, type Template } from './db'
import { todayISO } from './logic'
import { createWorkout } from './workoutStore'

export function blankTemplate(): Template {
  return { id: newId(), name: '', exerciseIds: [], createdAt: Date.now() }
}

export async function saveTemplate(t: Template): Promise<void> {
  await db.templates.put({ ...t, name: t.name.trim() })
}

export async function deleteTemplate(id: string): Promise<void> {
  // Trainings, die aus der Vorlage entstanden sind, bleiben erhalten.
  await db.templates.delete(id)
}

/**
 * Legt ein Training an und lädt die Übungen der Vorlage in ihrer Reihenfolge.
 * Übungen, die inzwischen gelöscht wurden, werden übersprungen.
 */
export async function startWorkoutFromTemplate(templateId: string, date = todayISO()): Promise<string> {
  return db.transaction('rw', [db.templates, db.exercises, db.workouts, db.workoutExercises], async () => {
    const template = await db.templates.get(templateId)
    if (!template) throw new Error('Vorlage nicht gefunden')
    const workoutId = await createWorkout(date, templateId)
    const exercises = await db.exercises.bulkGet(template.exerciseIds)
    const existing = template.exerciseIds.filter((_, i) => exercises[i])
    await db.workoutExercises.bulkAdd(
      existing.map((exerciseId, order) => ({ id: newId(), workoutId, exerciseId, order })),
    )
    return workoutId
  })
}
