import type { Category, ChartMetric, Exercise } from './db'

export const CATEGORIES: Category[] = ['Brust', 'Rücken', 'Beine', 'Schultern', 'Bizeps', 'Trizeps', 'Bauch', 'Cardio']

export const METRIC_LABELS: Record<ChartMetric, string> = {
  weight: 'Gewicht',
  level: 'Stufe',
  time: 'Zeit',
  timeSum: 'Gesamtzeit',
  reps: 'Wdh.',
}

type Measures = Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>

/** Welche Graph-Metriken für diese Übung sinnvoll sind (Reihenfolge = Priorität). */
export function availableMetrics(ex: Measures): ChartMetric[] {
  const m: ChartMetric[] = []
  if (ex.load === 'weight') m.push('weight')
  if (ex.load === 'level') m.push('level')
  if (ex.tracksTime) m.push('time', 'timeSum')
  // Wiederholungen als Graph nur bei Übungen ohne Gewicht/Stufe (siehe Spec).
  if (ex.tracksReps && ex.load === 'none') m.push('reps')
  return m
}

export function defaultChartMetric(ex: Measures): ChartMetric {
  return availableMetrics(ex)[0] ?? 'reps'
}

/** Ein Satz braucht immer Wiederholungen oder Zeit – Gewicht/Stufe allein ergibt keinen Sinn. */
export function hasValidMeasures(ex: Measures): boolean {
  return ex.tracksReps || ex.tracksTime
}

/** Bringt abhängige Felder in einen konsistenten Zustand (z. B. nach Ändern des Messtyps). */
export function normalizeExercise(ex: Exercise): Exercise {
  const out = { ...ex, name: ex.name.trim(), note: ex.note.trim() }
  if (out.load !== 'weight') out.perDumbbell = false
  if (!availableMetrics(out).includes(out.chartMetric)) out.chartMetric = defaultChartMetric(out)
  return out
}

/** Kurzbeschreibung der Eingabefelder, z. B. "kg/Hantel · Wdh." */
export function measureSummary(ex: Pick<Exercise, 'load' | 'perDumbbell' | 'tracksReps' | 'tracksTime'>): string {
  const parts: string[] = []
  if (ex.load === 'weight') parts.push(ex.perDumbbell ? 'kg/Hantel' : 'kg')
  if (ex.load === 'level') parts.push('Stufe')
  if (ex.tracksReps) parts.push('Wdh.')
  if (ex.tracksTime) parts.push('Zeit')
  return parts.join(' · ')
}

/** Für die Suche: klein, ohne Umlaut-Punkte ("Übung" findet man auch mit "ubung"). */
export function searchKey(s: string): string {
  return s.toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
}

export function compareByName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'de')
}
