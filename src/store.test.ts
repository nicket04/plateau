// Tests mit einer simulierten Datenbank (fake-indexeddb ersetzt IndexedDB in Node).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { ensureSeeded } from './seed'
import { saveTemplate, blankTemplate, startWorkoutFromTemplate } from './templateStore'
import {
  addExerciseToWorkout, addSet, createWorkout, deleteWorkoutIfEmpty, getActiveView, getLastSession, getLastTemplateNote, getSets, setActiveView, setWorkoutNote, updateSet,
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

  it('Training mit Notiz bleibt erhalten, auch ohne Sätze', async () => {
    const w = await createWorkout('2026-12-16')
    await setWorkoutNote(w, 'Schulter gezwickt, abgebrochen')
    await deleteWorkoutIfEmpty(w)
    expect((await db.workouts.get(w))?.note).toBe('Schulter gezwickt, abgebrochen')
  })

  it('nur Leerzeichen zählen nicht als Notiz', async () => {
    const w = await createWorkout('2026-12-16')
    await setWorkoutNote(w, '   ')
    await deleteWorkoutIfEmpty(w)
    expect(await db.workouts.get(w)).toBeUndefined()
  })
})

describe('Notiz vom letzten Mal', () => {
  async function done(date: string, templateId?: string, note?: string) {
    const w = await createWorkout(date, templateId)
    await addSet(await addExerciseToWorkout(w, 'seed-dips'))
    if (note !== undefined) await setWorkoutNote(w, note)
    return w
  }
  const current = async (date: string, templateId?: string) => (await db.workouts.get(await createWorkout(date, templateId)))!

  it('zeigt die Notiz vom letzten Training derselben Vorlage', async () => {
    await done('2026-12-06', 'push', 'alt')
    await done('2026-12-13', 'push', '  Schulter gezwickt  ')
    await done('2026-12-15', 'beine', 'andere Vorlage')
    await createWorkout('2026-12-16', 'push') // nie stattgefunden: keine Sätze, keine Notiz
    expect(await getLastTemplateNote(await current('2026-12-20', 'push'))).toEqual({ date: '2026-12-13', note: 'Schulter gezwickt' })
  })
  it('ein Training nur mit Notiz zählt auch als letztes Mal', async () => {
    await done('2026-12-06', 'push', 'alt')
    const w = await createWorkout('2026-12-13', 'push')
    await setWorkoutNote(w, 'abgebrochen')
    expect((await getLastTemplateNote(await current('2026-12-20', 'push')))?.note).toBe('abgebrochen')
  })
  it('letztes Mal ohne Notiz oder freies Training → kein Hinweis', async () => {
    await done('2026-12-06', 'push', 'alt')
    await done('2026-12-13', 'push')
    expect(await getLastTemplateNote(await current('2026-12-20', 'push'))).toBeNull()
    await done('2026-12-14', undefined, 'frei')
    expect(await getLastTemplateNote(await current('2026-12-20'))).toBeNull()
  })
})

describe('Plus/Minus in der Datenbank', () => {
  it('schnelles Mehrfach-Tippen verliert keinen Schritt', async () => {
    const { stepSetValue } = await import('./workoutStore')
    await db.sets.add({ id: 'step-1', workoutExerciseId: 'we-x', order: 0, isWarmup: false, createdAt: 1, weightKg: 60 })
    await Promise.all([1, 2, 3].map(() => stepSetValue('step-1', 'weightKg', 2.5, 1)))
    expect((await db.sets.get('step-1'))?.weightKg).toBe(67.5)
    await stepSetValue('step-1', 'reps', 1, 1)
    expect((await db.sets.get('step-1'))?.reps).toBe(1)
  })
})
