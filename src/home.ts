import type { Workout } from './db'
import { isEarlier } from './logic'

// Kleine Helfer für Schritt 4: zuletzt benutzte Übungen, Wochenübersicht, Wischgeste.

/** Ein Vorkommen einer Übung in einem Training (nur solche mit mindestens einem Satz). */
export interface ExerciseUse {
  exerciseId: string
  workout: Pick<Workout, 'date' | 'createdAt'>
}

/** Übungs-IDs, zuletzt benutzte zuerst, jede nur einmal. */
export function recentExerciseIds(uses: ExerciseUse[], limit = 8): string[] {
  const sorted = [...uses].sort((a, b) => (isEarlier(a.workout, b.workout) ? 1 : isEarlier(b.workout, a.workout) ? -1 : 0))
  const ids: string[] = []
  for (const u of sorted) {
    if (!ids.includes(u.exerciseId)) ids.push(u.exerciseId)
    if (ids.length === limit) break
  }
  return ids
}

/** Datum um n Tage verschieben (YYYY-MM-DD, lokale Zeit). */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + n)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** Die 7 Tage der Woche (Montag bis Sonntag), in der das Datum liegt. */
export function weekDays(iso: string): string[] {
  const [y, m, d] = iso.split('-').map(Number)
  const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7 // Montag = 0
  return Array.from({ length: 7 }, (_, i) => addDays(iso, i - weekday))
}

/**
 * Wischgeste auswerten: deutlich waagerecht und weit genug → Richtung, sonst null.
 * „next“ = nach links gewischt (nächste Übung), „prev“ = nach rechts gewischt.
 */
export function swipeDirection(dx: number, dy: number, ms: number): 'next' | 'prev' | null {
  if (ms > 700 || Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return null
  return dx < 0 ? 'next' : 'prev'
}
