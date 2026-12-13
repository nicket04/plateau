import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'

// Simuliert ein iPhone mit Daten aus Version 1 und prüft das echte Datenbank-Upgrade.
it('Datenbank-Upgrade 1 → 2: Arme wird Bizeps/Trizeps, Trainings bleiben erhalten', async () => {
  const old = new Dexie('plateau')
  old.version(1).stores({
    exercises: 'id, name, category, archived', templates: 'id, name', workouts: 'id, date, createdAt',
    workoutExercises: 'id, workoutId, exerciseId', sets: 'id, workoutExerciseId', meta: 'key',
  })
  await old.table('exercises').bulkAdd([
    { id: 'seed-french-press', name: 'French Press', category: 'Arme', note: 'eng greifen' },
    { id: 'seed-hammercurls', name: 'Hammercurls', category: 'Arme', note: '' },
    { id: 'seed-latzug', name: 'Latzug', category: 'Rücken', note: '' },
  ])
  await old.table('workouts').add({ id: 'w1', date: '2026-12-01', createdAt: 1 })
  await old.table('meta').add({ key: 'seeded', value: 1 })
  old.close()

  const { db } = await import('./db')
  await db.open()
  expect(db.verno).toBe(2)
  expect(await db.exercises.get('seed-french-press')).toMatchObject({ category: 'Trizeps', note: 'eng greifen' })
  expect((await db.exercises.get('seed-hammercurls'))?.category).toBe('Bizeps')
  expect((await db.exercises.get('seed-latzug'))?.category).toBe('Rücken')
  expect(await db.exercises.where('category').equals('Arme').count()).toBe(0)
  expect(await db.exercises.get('seed-konzentrationscurls')).toBeDefined()
  expect(await db.workouts.count()).toBe(1)
})
