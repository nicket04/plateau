import Dexie, { type EntityTable } from 'dexie'
import { migrateExercisesToV2 } from './migrations'

// ---- Datentypen (werden in Schritt 2 genutzt und ggf. verfeinert) ----

export type Category = 'Brust' | 'Rücken' | 'Beine' | 'Schultern' | 'Bizeps' | 'Trizeps' | 'Bauch' | 'Cardio'
export type Load = 'weight' | 'level' | 'none'
/** timeSum = Summe aller Zeiten eines Trainings (z. B. Cardio in mehreren Abschnitten). */
export type ChartMetric = 'weight' | 'level' | 'time' | 'timeSum' | 'reps'

export interface Exercise {
  id: string
  name: string
  category: Category
  note: string
  isCustom: boolean
  archived: boolean
  createdAt: number
  load: Load
  perDumbbell: boolean
  tracksReps: boolean
  tracksTime: boolean
  chartMetric: ChartMetric
  showChart: boolean
}

export interface Template {
  id: string
  name: string
  exerciseIds: string[]
  createdAt: number
}

export interface Workout {
  id: string
  date: string // YYYY-MM-DD
  templateId?: string
  createdAt: number
  /** Notiz zum ganzen Training an diesem Tag (z. B. „wenig geschlafen“). */
  note?: string
}

export interface WorkoutExercise {
  id: string
  workoutId: string
  exerciseId: string
  order: number
  note?: string
}

export interface WorkoutSet {
  id: string
  workoutExerciseId: string
  order: number
  isWarmup: boolean
  weightKg?: number
  level?: number
  reps?: number
  durationSec?: number
  createdAt: number
}

/** Einfache Schlüssel/Wert-Ablage, z. B. für das Datum des letzten Backups. */
export interface Meta {
  key: string
  value: unknown
}

// ---- Datenbank ----

export const db = new Dexie('plateau') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  templates: EntityTable<Template, 'id'>
  workouts: EntityTable<Workout, 'id'>
  workoutExercises: EntityTable<WorkoutExercise, 'id'>
  sets: EntityTable<WorkoutSet, 'id'>
  meta: EntityTable<Meta, 'key'>
}

// Jede Änderung am Datenmodell bekommt eine neue Version mit .upgrade(),
// damit vorhandene Daten erhalten bleiben.
// In den Strings stehen nur die Felder, nach denen gesucht/sortiert wird.
const STORES = {
  exercises: 'id, name, category, archived',
  templates: 'id, name',
  workouts: 'id, date, createdAt',
  workoutExercises: 'id, workoutId, exerciseId',
  sets: 'id, workoutExerciseId',
  meta: 'key',
}
db.version(1).stores(STORES)

// Version 2: Kategorie „Arme“ wird zu „Bizeps“ und „Trizeps“, neue Übungen in der Startliste.
db.version(2)
  .stores(STORES)
  .upgrade(async (tx) => {
    const table = tx.table<Exercise, string>('exercises')
    await table.bulkPut(migrateExercisesToV2(await table.toArray()))
  })

/**
 * Eindeutige ID. crypto.randomUUID gibt es nur in "sicheren" Kontexten (HTTPS/localhost),
 * beim Testen über http://<Mac-IP> im WLAN fehlt es auf dem iPhone, daher der Fallback.
 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
