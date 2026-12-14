import type { Exercise, WorkoutSet } from './db'
import { formatDuration, formatNumber, type SetValues } from './logic'

// Logik für die Satz-Eingabe: Sätze von heute mit denen vom letzten Mal vergleichen,
// Schrittweiten für die Plus/Minus-Tasten.

type Measures = Pick<Exercise, 'load' | 'perDumbbell' | 'tracksReps' | 'tracksTime'>
export type SetField = 'weightKg' | 'level' | 'reps' | 'durationSec'

/** Eine Zeile der Vergleichstabelle „Satz | Letztes Mal | Heute“. */
export interface CompareRow {
  key: string
  /** „W“ für Aufwärmsätze, sonst die Nummer des Arbeitssatzes */
  label: string
  isWarmup: boolean
  /** heutiger Satz – fehlt bei Zeilen, die nur vom letzten Mal stammen */
  today?: WorkoutSet
  /** passender Satz vom letzten Mal (gleiche Art, gleiche Position) */
  last?: WorkoutSet
}

/**
 * Ordnet die Sätze von heute denen vom letzten Mal zu:
 * Aufwärmsätze mit Aufwärmsätzen, Arbeitssätze mit Arbeitssätzen, jeweils nach Reihenfolge.
 * Sätze vom letzten Mal, die heute noch fehlen, kommen als eigene Zeilen ans Ende
 * (offene Aufwärmsätze nur, solange heute noch kein Arbeitssatz eingetragen ist).
 */
export function buildCompareRows(today: WorkoutSet[], last: WorkoutSet[]): CompareRow[] {
  const byOrder = (a: WorkoutSet, b: WorkoutSet) => a.order - b.order
  const lastWarm = [...last].sort(byOrder).filter((s) => s.isWarmup)
  const lastWork = [...last].sort(byOrder).filter((s) => !s.isWarmup)
  const rows: CompareRow[] = []
  let w = 0
  let k = 0
  for (const s of [...today].sort(byOrder)) {
    if (s.isWarmup) rows.push({ key: s.id, label: 'W', isWarmup: true, today: s, last: lastWarm[w++] })
    else rows.push({ key: s.id, label: String(++k), isWarmup: false, today: s, last: lastWork[k - 1] })
  }
  if (k === 0) {
    lastWarm.slice(w).forEach((s, i) => rows.push({ key: `last-w-${i}`, label: 'W', isWarmup: true, last: s }))
  }
  lastWork.slice(k).forEach((s, i) => rows.push({ key: `last-k-${i}`, label: String(k + i + 1), isWarmup: false, last: s }))
  return rows
}

/** Veränderung gegenüber dem letzten Mal, z. B. „+2,5 kg“, „+1 Wdh.“, „=“. */
export interface Delta {
  text: string
  tone: 'up' | 'down' | 'same'
}

const MINUS = '−'

/**
 * Vergleicht einen Satz mit dem vom letzten Mal. Zuerst zählt das Gewicht bzw. die Stufe,
 * bei Gleichstand die Wiederholungen, dann die Zeit. Fehlt ein Wert, gibt es keinen Vergleich.
 */
export function compareSet(ex: Measures, today: SetValues, last: SetValues): Delta | null {
  const parts: { t?: number; l?: number; fmt: (n: number) => string }[] = []
  if (ex.load === 'weight') parts.push({ t: today.weightKg, l: last.weightKg, fmt: (n) => `${formatNumber(n)} kg` })
  if (ex.load === 'level') parts.push({ t: today.level, l: last.level, fmt: (n) => `${formatNumber(n)} ${n === 1 ? 'Stufe' : 'Stufen'}` })
  if (ex.tracksReps) parts.push({ t: today.reps, l: last.reps, fmt: (n) => `${formatNumber(n)} Wdh.` })
  if (ex.tracksTime) parts.push({ t: today.durationSec, l: last.durationSec, fmt: (n) => formatDuration(n) })
  if (parts.length === 0 || parts.some((p) => p.t == null || p.l == null)) return null
  for (const p of parts) {
    const diff = Math.round(((p.t as number) - (p.l as number)) * 100) / 100
    if (diff > 0) return { text: `+${p.fmt(diff)}`, tone: 'up' }
    if (diff < 0) return { text: `${MINUS}${p.fmt(-diff)}`, tone: 'down' }
  }
  return { text: '=', tone: 'same' }
}

/** Schrittweite der Plus/Minus-Tasten. */
export function stepFor(ex: Pick<Exercise, 'perDumbbell'>, field: SetField, value?: number): number {
  switch (field) {
    case 'weightKg':
      // Langhantel/Maschine 5 kg; Kurzhanteln (Gewicht pro Hantel) weiter 2 kg
      return ex.perDumbbell ? 2 : 5
    case 'level':
    case 'reps':
      return 1
    case 'durationSec': {
      const v = value ?? 0
      return v < 60 ? 5 : v < 600 ? 15 : 60
    }
  }
}

/** Wert um einen Schritt verändern (nie unter 0, ohne Rundungsfehler). */
export function applyStep(value: number | undefined, step: number, dir: 1 | -1): number {
  return Math.max(0, Math.round(((value ?? 0) + dir * step) * 100) / 100)
}

// ---------- Bestwert ----------

/** Werte einer Übung in der Reihenfolge, in der sie zählen: Gewicht bzw. Stufe, dann Wdh., dann Zeit. */
function rankedFields(ex: Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>): SetField[] {
  const fields: SetField[] = []
  if (ex.load === 'weight') fields.push('weightKg')
  if (ex.load === 'level') fields.push('level')
  if (ex.tracksReps) fields.push('reps')
  if (ex.tracksTime) fields.push('durationSec')
  return fields
}

/**
 * Vergleicht zwei Sätze: > 0, wenn a besser ist. Zuerst zählt Gewicht bzw. Stufe,
 * bei Gleichstand die Wiederholungen, dann die Zeit. null, wenn ein Wert fehlt.
 */
export function compareValues(ex: Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>, a: SetValues, b: SetValues): number | null {
  const fields = rankedFields(ex)
  if (fields.length === 0 || fields.some((f) => a[f] == null || b[f] == null)) return null
  for (const f of fields) {
    const diff = Math.round(((a[f] as number) - (b[f] as number)) * 100) / 100
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * Welche heutigen Arbeitssätze sind ein neuer Bestwert? Ein Satz zählt, wenn er besser ist
 * als jeder Arbeitssatz aus früheren Trainings und als die heutigen Sätze davor.
 * Beim allerersten Training einer Übung gibt es noch nichts zu schlagen – dann kein Hinweis.
 */
export function newBestIds(
  ex: Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>,
  today: WorkoutSet[],
  earlier: WorkoutSet[],
): Set<string> {
  const ids = new Set<string>()
  const beats = (s: WorkoutSet, b: SetValues) => !s.isWarmup && (compareValues(ex, s, b) ?? 0) > 0
  const complete = (s: WorkoutSet) => !s.isWarmup && compareValues(ex, s, s) !== null

  let best: SetValues | undefined
  for (const s of earlier) {
    if (best ? beats(s, best) : complete(s)) best = s
  }
  if (!best) return ids
  for (const s of [...today].sort((a, b) => a.order - b.order)) {
    if (beats(s, best)) {
      ids.add(s.id)
      best = s
    }
  }
  return ids
}
