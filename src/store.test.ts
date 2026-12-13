// Tests mit einer simulierten Datenbank (fake-indexeddb ersetzt IndexedDB in Node).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { ensureSeeded } from './seed'
import { saveTemplate, blankTemplate, startWorkoutFromTemplate } from './templateStore'
import {
  addExerciseToWorkout, addSet, createWorkout, deleteWorkoutIfEmpty, getActiveView, getLastSession, getSets,
  setActiveView, updateSet,
} from './workoutStore'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await ensureSeeded()
})

describe('Startliste', () => {
  it('wird nur einmal angelegt; gelöschte Übungen kommen nicht zurück', async () => {
    const count = await db.exercises.count()
    await db.exercises.delete('seed-bankdruecken')
    await ensureSeeded()
    expect(await db.exercises.count()).toBe(count - 1)
  })
})

describe('Vorlagen', () => {
  it('Training aus Vorlage enthält die Übungen in Reihenfolge, gelöschte werden übersprungen', async () => {
    const t = { ...blankTemplate(), name: ' Push ', exerciseIds: ['seed-bankdruecken', 'gibt-es-nicht', 'seed-dips'] }
    await saveTemplate(t)
    expect((await db.templates.get(t.id))?.name).toBe('Push')

    const workoutId = await startWorkoutFromTemplate(t.id, '2026-12-13')
    const workout = await db.workouts.get(workoutId)
    expect(workout?.templateId).toBe(t.id)
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('order')
    expect(wes.map((we) => we.exerciseId)).toEqual(['seed-bankdruecken', 'seed-dips'])
  })
})

describe('Training', () => {
  it('Vorbefüllung und „Letztes Mal“ über mehrere Trainings', async () => {
    // Training 1 am 05.12.: Aufwärmen 40×12, dann 60×10
    const w1 = await createWorkout('2026-12-05')
    const we1 = await addExerciseToWorkout(w1, 'seed-bankdruecken')
    await addSet(we1)
    let [warm] = await getSets(we1)
    await updateSet(warm.id, { isWarmup: true, weightKg: 40, reps: 12 })
    await addSet(we1) // kein Arbeitssatz heute, keine Vorgeschichte → leer
    let sets = await getSets(we1)
    expect(sets[1].weightKg).toBeUndefined()
    await updateSet(sets[1].id, { weightKg: 60, reps: 10 })

    // Training 2 am 12.12.: erster Satz = erster Arbeitssatz vom 05.12.
    const w2 = await createWorkout('2026-12-12')
    const we2 = await addExerciseToWorkout(w2, 'seed-bankdruecken')
    await addSet(we2)
    sets = await getSets(we2)
    expect(sets[0]).toMatchObject({ weightKg: 60, reps: 10, isWarmup: false })

    const last = await getLastSession('seed-bankdruecken', (await db.workouts.get(w2))!)
    expect(last?.workout.id).toBe(w1)
    expect(last?.sets).toHaveLength(2)
  })

  it('gleiche Übung wird nicht doppelt hinzugefügt', async () => {
    const w = await createWorkout('2026-12-13')
    const a = await addExerciseToWorkout(w, 'seed-dips')
    const b = await addExerciseToWorkout(w, 'seed-dips')
    expect(a).toBe(b)
  })

  it('Training ohne Sätze wird beim Schließen entfernt, auch die offene Ansicht', async () => {
    const w = await createWorkout('2026-12-13')
    await addExerciseToWorkout(w, 'seed-dips')
    await setActiveView({ workoutId: w })
    await deleteWorkoutIfEmpty(w)
    expect(await db.workouts.get(w)).toBeUndefined()
    expect(await db.workoutExercises.count()).toBe(0)
    expect(await getActiveView()).toBeUndefined()
  })

  it('Training mit Sätzen bleibt erhalten', async () => {
    const w = await createWorkout('2026-12-13')
    await addSet(await addExerciseToWorkout(w, 'seed-dips'))
    await deleteWorkoutIfEmpty(w)
    expect(await db.workouts.get(w)).toBeDefined()
  })
})
