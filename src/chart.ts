// Reine Logik für den Verlaufsgraphen.
import type { ChartMetric, Workout, WorkoutSet } from './db'
import { formatDuration, formatNumber, isEarlier, todayISO } from './logic'

export interface ExerciseSession {
  workout: Workout
  workoutExerciseId: string
  note?: string
  sets: WorkoutSet[]
}

export type Range = '1m' | '3m' | '1y' | 'all'

export const RANGE_LABELS: Record<Range, string> = { '1m': '1 M', '3m': '3 M', '1y': '1 J', all: 'Alles' }

export interface ChartPoint {
  /** Zeitstempel (lokale Mitternacht) für die X-Achse */
  x: number
  value: number
  session: ExerciseSession
}

/**
 * Wert eines Trainings für die gewählte Metrik – nur aus Arbeitssätzen.
 * undefined, wenn kein Arbeitssatz einen passenden Wert hat.
 */
export function sessionValue(metric: ChartMetric, sets: WorkoutSet[]): number | undefined {
  const work = sets.filter((s) => !s.isWarmup)
  const pick = (f: (s: WorkoutSet) => number | undefined) =>
    work.map(f).filter((v): v is number => v != null)
  switch (metric) {
    case 'weight': return max(pick((s) => s.weightKg))
    case 'level': return max(pick((s) => s.level))
    case 'reps': return max(pick((s) => s.reps))
    case 'time': return max(pick((s) => s.durationSec))
    case 'timeSum': {
      const v = pick((s) => s.durationSec)
      return v.length ? v.reduce((a, b) => a + b, 0) : undefined
    }
  }
}

const max = (v: number[]) => (v.length ? Math.max(...v) : undefined)

/** Erstes Datum (inklusive), das im Zeitraum liegt; undefined = alles. */
export function rangeStart(range: Range, today = todayISO()): string | undefined {
  if (range === 'all') return undefined
  const [y, m, d] = today.split('-').map(Number)
  const months = range === '1m' ? 1 : range === '3m' ? 3 : 12
  const start = new Date(y, m - 1 - months, d)
  // Monatsüberlauf abfangen (z. B. 31.03. minus 1 Monat → 28./29.02.)
  if (start.getDate() !== d) start.setDate(0)
  const mm = String(start.getMonth() + 1).padStart(2, '0')
  const dd = String(start.getDate()).padStart(2, '0')
  return `${start.getFullYear()}-${mm}-${dd}`
}

export function dateToX(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

/** Ein Punkt pro Training, älteste zuerst. */
export function buildChartPoints(
  sessions: ExerciseSession[],
  metric: ChartMetric,
  range: Range,
  today = todayISO(),
): ChartPoint[] {
  const start = rangeStart(range, today)
  return sessions
    .filter((s) => !start || s.workout.date >= start)
    .sort((a, b) => (isEarlier(a.workout, b.workout) ? -1 : 1))
    .flatMap((session) => {
      const value = sessionValue(metric, session.sets)
      return value == null ? [] : [{ x: dateToX(session.workout.date), value, session }]
    })
}

/** Bestwert über alle Trainings (unabhängig vom Zeitraum). */
export function bestPoint(points: ChartPoint[]): ChartPoint | undefined {
  return points.reduce<ChartPoint | undefined>((best, p) => (!best || p.value > best.value ? p : best), undefined)
}

/** Wert passend zur Metrik formatieren, z. B. "62,5 kg", "Stufe 8", "30:00", "12 Wdh." */
export function formatMetricValue(metric: ChartMetric, value: number, perDumbbell = false): string {
  switch (metric) {
    case 'weight': return `${formatNumber(value)} ${perDumbbell ? 'kg/Hantel' : 'kg'}`
    case 'level': return `Stufe ${formatNumber(value)}`
    case 'reps': return `${formatNumber(value)} Wdh.`
    case 'time':
    case 'timeSum': return `${formatDuration(value)} min`
  }
}

/** Achsenbeschriftung (kurz) */
export function formatAxisValue(metric: ChartMetric, value: number): string {
  return metric === 'time' || metric === 'timeSum' ? formatDuration(Math.round(value)) : formatNumber(value)
}

/**
 * Runde Achsenschritte für die Y-Achse (höchstens 5 Werte):
 * Zeiten in ganzen Minuten, Gewichte in 1/2,5/5/10 … kg, sonst ganze Zahlen.
 */
export function yAxisTicks(values: number[], metric: ChartMetric): number[] {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const steps =
    metric === 'time' || metric === 'timeSum' ? [60, 120, 300, 600, 900, 1800, 3600, 7200]
    : metric === 'weight' ? [1, 2.5, 5, 10, 20, 25, 50, 100, 250]
    : [1, 2, 5, 10, 20, 50, 100, 200, 500]
  let ticks: number[] = []
  for (const step of steps) {
    let start = Math.floor(lo / step) * step
    let end = Math.ceil(hi / step) * step
    if (start === end) {
      // Nur ein Wert: Linie in die Mitte legen.
      start = Math.max(0, start - step)
      end += step
    }
    ticks = []
    for (let v = start; v <= end + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100)
    if (ticks.length <= 5) return ticks
  }
  return ticks
}
