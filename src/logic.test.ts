import { describe, expect, it } from 'vitest'
import type { Exercise, Workout, WorkoutSet } from './db'
import {
  compareWorkoutsNewestFirst, formatDateWeekday, formatMonth, groupByMonth, moveItem,
  durationFromInput, formatDateShort, formatDuration, formatSet, isEarlier, parseDecimal, parseInteger,
  pickLastOfTemplate, pickLastSession, prefillSet, todayISO, type Session,
} from './logic'

type Ex = Pick<Exercise, 'load' | 'perDumbbell' | 'tracksReps' | 'tracksTime'>
const bench: Ex = { load: 'weight', perDumbbell: false, tracksReps: true, tracksTime: false }
const dumbbell: Ex = { ...bench, perDumbbell: true }
const cardio: Ex = { load: 'level', perDumbbell: false, tracksReps: false, tracksTime: true }
const plank: Ex = { load: 'none', perDumbbell: false, tracksReps: false, tracksTime: true }
const pullup: Ex = { load: 'none', perDumbbell: false, tracksReps: true, tracksTime: false }

let n = 0
function set(values: Partial<WorkoutSet>): WorkoutSet {
  n++
  return { id: `s${n}`, workoutExerciseId: 'we', order: n, isWarmup: false, createdAt: n, ...values }
}
const workout = (id: string, date: string, createdAt = 0): Workout => ({ id, date, createdAt })

describe('Zahlen und Zeiten', () => {
  it('liest Kommazahlen', () => {
    expect(parseDecimal('22,5')).toBe(22.5)
    expect(parseDecimal('22.5')).toBe(22.5)
    expect(parseDecimal('22,')).toBe(22)
    expect(parseDecimal('')).toBeUndefined()
    expect(parseDecimal('abc')).toBeNull()
    expect(parseInteger('10')).toBe(10)
    expect(parseInteger('1,5')).toBeNull()
  })
  it('Zeiteingabe wie an der Mikrowelle', () => {
    expect(durationFromInput('45')).toBe(45)
    expect(durationFromInput('130')).toBe(90)
    expect(durationFromInput('3000')).toBe(1800)
    expect(durationFromInput('1:30')).toBe(90)
    expect(durationFromInput('0:451')).toBe(4 * 60 + 51) // eine Ziffer an "0:45" angehängt
    expect(durationFromInput('0:4')).toBe(4) // Backspace auf "0:45"
    expect(durationFromInput('')).toBeUndefined()
    expect(formatDuration(90)).toBe('1:30')
    expect(formatDuration(3600)).toBe('60:00')
  })
})

describe('Datum', () => {
  it('nutzt die lokale Zeit', () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
  it('kurzes Datum mit Jahr nur bei anderem Jahr', () => {
    expect(formatDateShort('2026-12-05', '2026-12-12')).toBe('05.12.')
    expect(formatDateShort('2025-12-05', '2026-12-12')).toBe('05.12.25')
  })
})

describe('formatSet', () => {
  it('Gewicht × Wdh.', () => {
    expect(formatSet(bench, { weightKg: 62.5, reps: 8 })).toBe('62,5 kg × 8')
  })
  it('pro Hantel', () => {
    expect(formatSet(dumbbell, { weightKg: 20, reps: 10 })).toBe('20 kg/Hantel × 10')
  })
  it('Stufe + Zeit', () => {
    expect(formatSet(cardio, { level: 8, durationSec: 1800 })).toBe('Stufe 8 · 30:00')
  })
  it('nur Zeit / nur Wdh.', () => {
    expect(formatSet(plank, { durationSec: 90 })).toBe('1:30 min')
    expect(formatSet(pullup, { reps: 12 })).toBe('12 Wdh.')
  })
  it('fehlende Werte als Strich', () => {
    expect(formatSet(bench, { reps: 8 })).toBe('– kg × 8')
  })
})

describe('Vorbefüllung', () => {
  const last = [
    set({ isWarmup: true, weightKg: 40, reps: 12 }),
    set({ weightKg: 60, reps: 10 }),
    set({ weightKg: 62.5, reps: 8 }),
  ]
  it('erster Satz heute → erster Arbeitssatz vom letzten Mal (nicht der Aufwärmsatz)', () => {
    expect(prefillSet(bench, [], last)).toEqual({ weightKg: 60, reps: 10 })
  })
  it('nur Aufwärmsätze heute → trotzdem erster Arbeitssatz vom letzten Mal', () => {
    const today = [set({ isWarmup: true, weightKg: 30, reps: 15 })]
    expect(prefillSet(bench, today, last)).toEqual({ weightKg: 60, reps: 10 })
  })
  it('weiterer Satz → letzter Arbeitssatz von heute', () => {
    const today = [set({ weightKg: 65, reps: 9 }), set({ weightKg: 67.5, reps: 7 }), set({ isWarmup: true, weightKg: 20, reps: 5 })]
    expect(prefillSet(bench, today, last)).toEqual({ weightKg: 67.5, reps: 7 })
  })
  it('ohne Vorgeschichte → leer', () => {
    expect(prefillSet(bench, [], [])).toEqual({})
  })
  it('übernimmt nur Felder des Messtyps', () => {
    const stray = [set({ weightKg: 50, level: 3, reps: 10, durationSec: 60 })]
    expect(prefillSet(cardio, [], stray)).toEqual({ level: 3, durationSec: 60 })
  })
})

describe('Letztes Mal', () => {
  const s = [set({ weightKg: 60, reps: 10 })]
  const current = workout('cur', '2026-12-12', 500)
  const session = (w: Workout, sets = s): Session => ({ workout: w, sets })

  it('nimmt die neueste frühere Einheit', () => {
    const r = pickLastSession(
      [session(workout('a', '2026-12-01')), session(workout('b', '2026-12-08')), session(workout('c', '2026-11-20'))],
      current,
    )
    expect(r?.workout.id).toBe('b')
  })
  it('ignoriert das aktuelle und spätere Trainings', () => {
    const r = pickLastSession(
      [session(current), session(workout('later', '2026-12-15')), session(workout('a', '2026-12-01'))],
      current,
    )
    expect(r?.workout.id).toBe('a')
  })
  it('gleiches Datum: das zuletzt (aber vorher) angelegte', () => {
    const r = pickLastSession(
      [session(workout('m', '2026-12-12', 100)), session(workout('n', '2026-12-12', 300)), session(workout('o', '2026-12-12', 900))],
      current,
    )
    expect(r?.workout.id).toBe('n')
  })
  it('überspringt Einheiten ohne Sätze', () => {
    const r = pickLastSession(
      [session(workout('empty', '2026-12-10'), []), session(workout('a', '2026-12-01'))],
      current,
    )
    expect(r?.workout.id).toBe('a')
  })
  it('keine frühere Einheit → null', () => {
    expect(pickLastSession([], current)).toBeNull()
  })
  it('isEarlier', () => {
    expect(isEarlier(workout('x', '2026-01-01', 9), workout('y', '2026-01-02', 1))).toBe(true)
  })
})

describe('Letztes Training derselben Vorlage', () => {
  const tpl = (id: string, date: string, templateId?: string): Workout => ({ ...workout(id, date), templateId })
  const current = tpl('cur', '2026-12-20', 'push')

  it('nimmt das neueste frühere Training mit derselben Vorlage', () => {
    const all = [
      tpl('a', '2026-12-06', 'push'), tpl('b', '2026-12-13', 'push'), tpl('beine', '2026-12-16', 'beine'),
      tpl('frei', '2026-12-17'), tpl('later', '2026-12-24', 'push'), current,
    ]
    expect(pickLastOfTemplate(all, current)?.id).toBe('b')
  })
  it('freies Training oder kein früheres → null', () => {
    expect(pickLastOfTemplate([tpl('a', '2026-12-06')], tpl('cur', '2026-12-20'))).toBeNull()
    expect(pickLastOfTemplate([current], current)).toBeNull()
  })
})

describe('Verlauf', () => {
  it('Wochentag + kurzes Datum', () => {
    expect(formatDateWeekday('2026-12-12', '2026-12-13')).toBe('Sa, 12.12.')
  })
  it('Monatsname', () => {
    expect(formatMonth('2026-12-01')).toBe('Dezember 2026')
  })
  it('sortiert neueste zuerst, bei gleichem Datum das zuletzt angelegte zuerst', () => {
    const ws = [workout('a', '2026-12-01', 1), workout('b', '2026-12-12', 1), workout('c', '2026-12-12', 5)]
    expect(ws.sort(compareWorkoutsNewestFirst).map((w) => w.id)).toEqual(['c', 'b', 'a'])
  })
  it('gruppiert nach Monat', () => {
    const ws = [workout('a', '2026-12-12'), workout('b', '2026-12-01'), workout('c', '2026-11-30')]
    expect(groupByMonth(ws, (w) => w.date).map((g) => [g.month, g.items.map((w) => w.id)])).toEqual([
      ['2026-12', ['a', 'b']],
      ['2026-11', ['c']],
    ])
  })
})

describe('moveItem', () => {
  it('verschiebt nach oben und unten', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })
  it('ignoriert ungültige Positionen', () => {
    const list = ['a', 'b']
    expect(moveItem(list, 0, -1)).toBe(list)
    expect(moveItem(list, 1, 2)).toBe(list)
  })
})
