import { describe, expect, it } from 'vitest'
import type { WorkoutSet } from './db'
import { applyStep, buildCompareRows, compareSet, newBestIds, stepFor } from './entry'

const set = (id: string, order: number, values: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id, workoutExerciseId: 'we', order, isWarmup: false, createdAt: order, ...values,
})
const barbell = { load: 'weight' as const, perDumbbell: false, tracksReps: true, tracksTime: false }

describe('buildCompareRows', () => {
  const last = [
    set('lw', 0, { isWarmup: true, weightKg: 40, reps: 12 }),
    set('l1', 1, { weightKg: 62.5, reps: 10 }),
    set('l2', 2, { weightKg: 62.5, reps: 8 }),
  ]

  it('ohne heutige Sätze: alle Sätze vom letzten Mal als offene Zeilen', () => {
    const rows = buildCompareRows([], last)
    expect(rows.map((r) => [r.label, r.last?.id, r.today?.id])).toEqual([
      ['W', 'lw', undefined],
      ['1', 'l1', undefined],
      ['2', 'l2', undefined],
    ])
  })

  it('Arbeitssätze werden nach Position zugeordnet, Aufwärmsätze getrennt', () => {
    const today = [set('t1', 0, { weightKg: 62.5, reps: 10 })]
    const rows = buildCompareRows(today, last)
    // heute ohne Aufwärmsatz begonnen → offener Aufwärmsatz wird nicht mehr angezeigt
    expect(rows.map((r) => [r.label, r.last?.id, r.today?.id])).toEqual([
      ['1', 'l1', 't1'],
      ['2', 'l2', undefined],
    ])
  })

  it('mehr Sätze als letztes Mal: neue Zeilen ohne Vergleich', () => {
    const today = [set('t1', 0), set('t2', 1), set('t3', 2)]
    const rows = buildCompareRows(today, last)
    expect(rows.map((r) => [r.label, r.last?.id])).toEqual([['1', 'l1'], ['2', 'l2'], ['3', undefined]])
  })

  it('kein letztes Mal: nur heutige Sätze', () => {
    const rows = buildCompareRows([set('t1', 0, { isWarmup: true }), set('t2', 1)], [])
    expect(rows.map((r) => r.label)).toEqual(['W', '1'])
  })
})

describe('compareSet', () => {
  it('mehr Gewicht zählt vor Wiederholungen', () => {
    expect(compareSet(barbell, { weightKg: 65, reps: 6 }, { weightKg: 62.5, reps: 8 })).toEqual({ text: '+2,5 kg', tone: 'up' })
  })
  it('gleiches Gewicht → Wiederholungen', () => {
    expect(compareSet(barbell, { weightKg: 62.5, reps: 9 }, { weightKg: 62.5, reps: 8 })).toEqual({ text: '+1 Wdh.', tone: 'up' })
    expect(compareSet(barbell, { weightKg: 62.5, reps: 7 }, { weightKg: 62.5, reps: 8 })).toEqual({ text: '−1 Wdh.', tone: 'down' })
  })
  it('gleich → „=“, fehlender Wert → kein Vergleich', () => {
    expect(compareSet(barbell, { weightKg: 60, reps: 8 }, { weightKg: 60, reps: 8 })).toEqual({ text: '=', tone: 'same' })
    expect(compareSet(barbell, { weightKg: 60 }, { weightKg: 60, reps: 8 })).toBeNull()
  })
  it('Stufe und Zeit (Cardio)', () => {
    const bike = { load: 'level' as const, perDumbbell: false, tracksReps: false, tracksTime: true }
    expect(compareSet(bike, { level: 8, durationSec: 1800 }, { level: 8, durationSec: 1500 })).toEqual({ text: '+5:00', tone: 'up' })
    expect(compareSet(bike, { level: 7, durationSec: 1800 }, { level: 8, durationSec: 1500 })).toEqual({ text: '−1 Stufe', tone: 'down' })
  })
})

describe('Plus/Minus', () => {
  it('Schrittweiten', () => {
    expect(stepFor({ perDumbbell: false }, 'weightKg')).toBe(2.5)
    expect(stepFor({ perDumbbell: true }, 'weightKg')).toBe(2)
    expect(stepFor({ perDumbbell: false }, 'reps')).toBe(1)
    expect(stepFor({ perDumbbell: false }, 'durationSec', 45)).toBe(5)
    expect(stepFor({ perDumbbell: false }, 'durationSec', 90)).toBe(15)
    expect(stepFor({ perDumbbell: false }, 'durationSec', 1800)).toBe(60)
  })
  it('applyStep rundet sauber und geht nie unter 0', () => {
    expect(applyStep(62.5, 2.5, 1)).toBe(65)
    expect(applyStep(0.1, 0.2, 1)).toBe(0.3)
    expect(applyStep(1, 2.5, -1)).toBe(0)
    expect(applyStep(undefined, 1, 1)).toBe(1)
  })
})

describe('Bestwert', () => {
  const earlier = [
    set('a', 0, { weightKg: 65, reps: 6 }),
    set('b', 1, { weightKg: 62.5, reps: 12 }),
    set('w', 2, { isWarmup: true, weightKg: 100, reps: 1 }), // Aufwärmsätze zählen nie
  ]
  const ids = (today: WorkoutSet[]) => [...newBestIds(barbell, today, earlier)]

  it('mehr Gewicht als je zuvor, oder gleiches Gewicht mit mehr Wdh.', () => {
    expect(ids([set('t1', 0, { weightKg: 67.5, reps: 3 })])).toEqual(['t1'])
    expect(ids([set('t1', 0, { weightKg: 65, reps: 7 })])).toEqual(['t1'])
  })
  it('gleich gut oder weniger Gewicht mit mehr Wdh. ist kein Bestwert', () => {
    expect(ids([set('t1', 0, { weightKg: 65, reps: 6 })])).toEqual([])
    expect(ids([set('t1', 0, { weightKg: 62.5, reps: 15 })])).toEqual([])
  })
  it('heute zählt nur, wer auch die Sätze davor schlägt', () => {
    const today = [set('t1', 0, { weightKg: 67.5, reps: 5 }), set('t2', 1, { weightKg: 67.5, reps: 5 }), set('t3', 2, { weightKg: 67.5, reps: 6 })]
    expect(ids(today)).toEqual(['t1', 't3'])
  })
  it('kein Hinweis beim ersten Training, bei Aufwärmsätzen oder fehlenden Werten', () => {
    expect([...newBestIds(barbell, [set('t1', 0, { weightKg: 80, reps: 5 })], [])]).toEqual([])
    expect(ids([set('t1', 0, { isWarmup: true, weightKg: 80, reps: 5 })])).toEqual([])
    expect(ids([set('t1', 0, { weightKg: 80 })])).toEqual([])
  })
  it('Cardio: höhere Stufe, sonst längere Zeit', () => {
    const bike = { load: 'level' as const, tracksReps: false, tracksTime: true }
    const prev = [set('p', 0, { level: 8, durationSec: 1800 })]
    expect([...newBestIds(bike, [set('t1', 0, { level: 8, durationSec: 1860 })], prev)]).toEqual(['t1'])
    expect([...newBestIds(bike, [set('t1', 0, { level: 7, durationSec: 3600 })], prev)]).toEqual([])
  })
})
