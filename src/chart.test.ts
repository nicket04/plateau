import { describe, expect, it } from 'vitest'
import type { Workout, WorkoutSet } from './db'
import { bestPoint, buildChartPoints, formatMetricValue, rangeStart, sessionValue, yAxisTicks, type ExerciseSession } from './chart'

let n = 0
function set(values: Partial<WorkoutSet>): WorkoutSet {
  n++
  return { id: `s${n}`, workoutExerciseId: 'we', order: n, isWarmup: false, createdAt: n, ...values }
}
function session(date: string, sets: WorkoutSet[], createdAt = 0): ExerciseSession {
  const workout: Workout = { id: `w-${date}-${createdAt}`, date, createdAt }
  return { workout, workoutExerciseId: `we-${date}`, sets }
}

describe('sessionValue (nur Arbeitssätze)', () => {
  const sets = [
    set({ isWarmup: true, weightKg: 100, reps: 20, level: 20, durationSec: 999 }),
    set({ weightKg: 60, reps: 10, level: 5, durationSec: 600 }),
    set({ weightKg: 62.5, reps: 8, level: 7, durationSec: 300 }),
  ]
  it('Gewicht: schwerster Arbeitssatz', () => expect(sessionValue('weight', sets)).toBe(62.5))
  it('Stufe: höchste Stufe', () => expect(sessionValue('level', sets)).toBe(7))
  it('Wdh.: meiste Wdh. in einem Satz', () => expect(sessionValue('reps', sets)).toBe(10))
  it('Zeit: längste Zeit', () => expect(sessionValue('time', sets)).toBe(600))
  it('Gesamtzeit: Summe', () => expect(sessionValue('timeSum', sets)).toBe(900))
  it('nur Aufwärmsätze → kein Wert', () => {
    expect(sessionValue('weight', [set({ isWarmup: true, weightKg: 40 })])).toBeUndefined()
  })
  it('fehlende Werte werden ignoriert', () => {
    expect(sessionValue('weight', [set({ reps: 10 }), set({ weightKg: 50, reps: 8 })])).toBe(50)
  })
})

describe('rangeStart', () => {
  it('Monate zurück', () => {
    expect(rangeStart('1m', '2026-12-13')).toBe('2026-11-13')
    expect(rangeStart('3m', '2026-12-13')).toBe('2026-09-13')
    expect(rangeStart('1y', '2026-12-13')).toBe('2025-12-13')
    expect(rangeStart('all', '2026-12-13')).toBeUndefined()
  })
  it('Monatsende', () => {
    expect(rangeStart('1m', '2026-03-31')).toBe('2026-02-28')
  })
})

describe('buildChartPoints', () => {
  const sessions = [
    session('2026-12-05', [set({ weightKg: 60, reps: 10 })]),
    session('2026-08-01', [set({ weightKg: 50, reps: 10 })]),
    session('2026-11-20', [set({ isWarmup: true, weightKg: 40 })]), // nur Aufwärmen → kein Punkt
    session('2026-12-10', []), // übersprungen → kein Punkt
  ]
  it('ein Punkt pro Training, älteste zuerst, ohne leere Einheiten', () => {
    const pts = buildChartPoints(sessions, 'weight', 'all', '2026-12-13')
    expect(pts.map((p) => [p.session.workout.date, p.value])).toEqual([
      ['2026-08-01', 50],
      ['2026-12-05', 60],
    ])
  })
  it('Zeitraum-Filter', () => {
    const pts = buildChartPoints(sessions, 'weight', '3m', '2026-12-13')
    expect(pts.map((p) => p.session.workout.date)).toEqual(['2026-12-05'])
  })
  it('Bestwert', () => {
    expect(bestPoint(buildChartPoints(sessions, 'weight', 'all', '2026-12-13'))?.value).toBe(60)
    expect(bestPoint([])).toBeUndefined()
  })
})

describe('formatMetricValue', () => {
  it('formatiert je Metrik', () => {
    expect(formatMetricValue('weight', 22.5, true)).toBe('22,5 kg/Hantel')
    expect(formatMetricValue('level', 8)).toBe('Stufe 8')
    expect(formatMetricValue('timeSum', 1800)).toBe('30:00 min')
    expect(formatMetricValue('reps', 12)).toBe('12 Wdh.')
  })
})

describe('yAxisTicks', () => {
  it('Zeit in ganzen Minuten, konstanter Wert in der Mitte', () => {
    expect(yAxisTicks([1500, 1500], 'timeSum')).toEqual([1440, 1500, 1560])
  })
  it('Gewicht in runden Schritten', () => {
    expect(yAxisTicks([55, 62.5], 'weight')).toEqual([55, 57.5, 60, 62.5])
    expect(yAxisTicks([20, 140], 'weight')).toEqual([0, 50, 100, 150])
  })
  it('Wiederholungen ganzzahlig, nicht unter 0', () => {
    expect(yAxisTicks([0, 0], 'reps')).toEqual([0, 1])
    expect(yAxisTicks([8, 12], 'reps')).toEqual([8, 9, 10, 11, 12])
  })
})
