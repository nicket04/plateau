// Export/Import aller Daten (JSON) und CSV-Export der Sätze.
import { db, type Exercise, type Template, type Workout, type WorkoutExercise, type WorkoutSet } from './db'
import { formatDuration, isEarlier, todayISO } from './logic'
import { migrateExercisesToV2 } from './migrations'

/**
 * Wird erhöht, wenn sich das Format ändert. Ältere Backups werden dann beim Import umgewandelt.
 * 2: Kategorie „Arme“ aufgeteilt in „Bizeps“ und „Trizeps“.
 */
export const SCHEMA_VERSION = 2

export interface BackupData {
  exercises: Exercise[]
  templates: Template[]
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
}

export interface BackupFile {
  app: 'plateau'
  schemaVersion: number
  exportedAt: string
  data: BackupData
}

const TABLES = ['exercises', 'templates', 'workouts', 'workoutExercises', 'sets'] as const

// ---------- Export ----------

export async function exportBackup(now = new Date()): Promise<BackupFile> {
  return db.transaction('r', [db.exercises, db.templates, db.workouts, db.workoutExercises, db.sets], async () => ({
    app: 'plateau' as const,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: {
      exercises: await db.exercises.toArray(),
      templates: await db.templates.toArray(),
      workouts: await db.workouts.toArray(),
      workoutExercises: await db.workoutExercises.toArray(),
      sets: await db.sets.toArray(),
    },
  }))
}

// ---------- Prüfen ----------

/**
 * Prüft eine eingelesene Datei. Wirft einen Fehler mit verständlicher Meldung,
 * wenn es kein (passendes) Plateau-Backup ist.
 */
export function parseBackup(text: string): BackupFile {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist keine gültige JSON-Datei.')
  }
  const f = json as Partial<BackupFile>
  if (!f || typeof f !== 'object' || f.app !== 'plateau') {
    throw new Error('Die Datei ist kein Plateau-Backup.')
  }
  if (typeof f.schemaVersion !== 'number' || f.schemaVersion < 1) {
    throw new Error('Das Backup hat keine gültige Versionsnummer.')
  }
  if (f.schemaVersion > SCHEMA_VERSION) {
    throw new Error('Das Backup stammt aus einer neueren App-Version. Bitte aktualisiere die App zuerst.')
  }
  const data = f.data as Partial<BackupData> | undefined
  for (const table of TABLES) {
    const rows = data?.[table]
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || typeof r.id !== 'string')) {
      throw new Error(`Das Backup ist unvollständig oder beschädigt (${table}).`)
    }
  }
  // Ältere Backups auf den aktuellen Stand bringen.
  const file = f as BackupFile
  if (file.schemaVersion < 2) {
    file.data.exercises = migrateExercisesToV2(file.data.exercises)
    file.schemaVersion = 2
  }
  return file
}

export function summarizeBackup(f: BackupFile): string {
  const d = new Date(f.exportedAt)
  const date = isNaN(d.getTime()) ? 'unbekanntem Datum' : d.toLocaleDateString('de-DE')
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  return (
    `Backup vom ${date}: ${n(f.data.workouts.length, 'Training', 'Trainings')}, ` +
    `${n(f.data.exercises.length, 'Übung', 'Übungen')}, ${n(f.data.templates.length, 'Vorlage', 'Vorlagen')}`
  )
}

// ---------- Import ----------

/** Ersetzt ALLE Daten auf dem Gerät durch das Backup. */
export async function importBackup(f: BackupFile): Promise<void> {
  await db.transaction('rw', [db.exercises, db.templates, db.workouts, db.workoutExercises, db.sets, db.meta], async () => {
    for (const table of TABLES) {
      await db[table].clear()
      // Typen sind durch parseBackup geprüft; bulkAdd schreibt alles auf einmal.
      await (db[table] as unknown as { bulkAdd: (rows: unknown[]) => Promise<unknown> }).bulkAdd(f.data[table])
    }
    // Startliste nicht erneut anlegen, offenes Training vergessen (es gehört zu den alten Daten).
    await db.meta.put({ key: 'seeded', value: Date.now() })
    await db.meta.delete('activeView')
  })
}

// ---------- CSV ----------

export const CSV_HEADER = ['Datum', 'Übung', 'Satz-Nr.', 'Aufwärmsatz', 'Gewicht (kg)', 'Stufe', 'Wdh.', 'Zeit', 'Notiz']

/** Feld für CSV mit Semikolon (deutsches Excel/Numbers) maskieren. */
export function csvField(v: string | number | undefined): string {
  if (v == null) return ''
  const s = typeof v === 'number' ? String(v).replace('.', ',') : v
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Eine Zeile pro Satz, chronologisch sortiert. Mit BOM, damit Excel Umlaute richtig anzeigt. */
export function buildCsv(data: BackupData): string {
  const workouts = new Map(data.workouts.map((w) => [w.id, w]))
  const exercises = new Map(data.exercises.map((e) => [e.id, e]))
  const wes = new Map(data.workoutExercises.map((we) => [we.id, we]))

  const rows = data.sets
    .map((s) => {
      const we = wes.get(s.workoutExerciseId)
      const w = we && workouts.get(we.workoutId)
      return we && w ? { s, we, w, ex: exercises.get(we.exerciseId) } : null
    })
    .filter((r) => r !== null)
    .sort((a, b) => {
      if (a.w.id !== b.w.id) return isEarlier(a.w, b.w) ? -1 : 1
      return a.we.order - b.we.order || a.s.order - b.s.order
    })

  // Satz-Nr. = Position innerhalb der Übung im jeweiligen Training (inkl. Aufwärmsätzen)
  const counter = new Map<string, number>()
  const lines = rows.map(({ s, we, w, ex }) => {
    const no = (counter.get(we.id) ?? 0) + 1
    counter.set(we.id, no)
    return [
      w.date,
      ex?.name ?? 'Gelöschte Übung',
      no,
      s.isWarmup ? 'ja' : 'nein',
      s.weightKg,
      s.level,
      s.reps,
      s.durationSec == null ? undefined : formatDuration(s.durationSec),
      we.note,
    ].map(csvField).join(';')
  })
  return '﻿' + [CSV_HEADER.join(';'), ...lines].join('\r\n') + '\r\n'
}

export function backupFileName(kind: 'json' | 'csv', today = todayISO()): string {
  return kind === 'json' ? `plateau-backup-${today}.json` : `plateau-saetze-${today}.csv`
}

// ---------- Backup-Erinnerung ----------

export const REMINDER_DAYS = 14

/** Erinnern, wenn es Trainings gibt und das letzte Backup fehlt oder älter als 14 Tage ist. */
export function needsBackupReminder(lastBackupAt: number | undefined, workoutCount: number, now = Date.now()): boolean {
  if (workoutCount === 0) return false
  if (lastBackupAt == null) return true
  return now - lastBackupAt > REMINDER_DAYS * 24 * 60 * 60 * 1000
}

export function daysSince(ts: number, now = Date.now()): number {
  return Math.floor((now - ts) / (24 * 60 * 60 * 1000))
}

// ---------- Datum des letzten Backups ----------

export async function getLastBackupAt(): Promise<number | undefined> {
  return (await db.meta.get('lastBackupAt'))?.value as number | undefined
}

export async function setLastBackupAt(ts = Date.now()): Promise<void> {
  await db.meta.put({ key: 'lastBackupAt', value: ts })
}

/** "heute", "vor 1 Tag", "vor 20 Tagen", "noch keins" */
export function formatBackupAge(lastBackupAt: number | undefined, now = Date.now()): string {
  if (lastBackupAt == null) return 'noch keins'
  const d = daysSince(lastBackupAt, now)
  return d <= 0 ? 'heute' : `vor ${d} ${d === 1 ? 'Tag' : 'Tagen'}`
}
