import { db } from './db'
import { buildSeedExercises } from './seedData'

export { buildSeedExercises }

/**
 * Legt die Startliste genau einmal an. Ein Merker in "meta" verhindert,
 * dass gelöschte Übungen beim nächsten Start wieder auftauchen.
 */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.exercises, db.meta, async () => {
    if (await db.meta.get('seeded')) return
    await db.exercises.bulkPut(buildSeedExercises())
    await db.meta.put({ key: 'seeded', value: Date.now() })
  })
}
