// Umwandlungen für Daten aus älteren App-Versionen (Datenbank-Upgrade und Backup-Import).
import type { Category, Exercise } from './db'
import { buildSeedExercises } from './seedData'

/** Übungen, die mit Version 2 neu in die Startliste kamen. */
const NEW_IN_V2 = [
  'Konzentrationscurls',
  'Scottcurls (Maschine)',
  'Trizepsdrücken am Kabel mit Seil',
  'Überkopf-Trizepsdrücken (Kurzhantel)',
  'Trizeps-Kickbacks',
]

/** Frühere „Arme“-Übung einordnen: am Namen erkennbare Trizeps-Übungen → Trizeps, sonst Bizeps. */
export function armCategory(name: string): Extract<Category, 'Bizeps' | 'Trizeps'> {
  return /trizeps|triceps|french|kickback|pushdown|push-down|skull|stirn|dips/i.test(name) ? 'Trizeps' : 'Bizeps'
}

/**
 * Version 1 → 2: Kategorie „Arme“ wird zu „Bizeps“ oder „Trizeps“, und die neuen Übungen der
 * Startliste kommen dazu (außer es gibt schon eine Übung mit gleicher ID oder gleichem Namen).
 */
export function migrateExercisesToV2(exercises: Exercise[], now = Date.now()): Exercise[] {
  const migrated = exercises.map((e) =>
    (e.category as string) === 'Arme' ? { ...e, category: armCategory(String(e.name ?? '')) } : e,
  )
  const ids = new Set(migrated.map((e) => e.id))
  const names = new Set(migrated.map((e) => String(e.name ?? '').toLowerCase()))
  const added = buildSeedExercises(now).filter(
    (e) => NEW_IN_V2.includes(e.name) && !ids.has(e.id) && !names.has(e.name.toLowerCase()),
  )
  return [...migrated, ...added]
}
