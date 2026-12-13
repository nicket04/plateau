import { describe, expect, it } from 'vitest'
import type { Exercise } from './db'
import { availableMetrics, defaultChartMetric, hasValidMeasures, measureSummary, normalizeExercise, searchKey } from './exercise'
import { buildSeedExercises } from './seed'

const base: Exercise = {
  id: 'x', name: 'Test', category: 'Brust', note: '', isCustom: true, archived: false, createdAt: 0,
  load: 'weight', perDumbbell: false, tracksReps: true, tracksTime: false, chartMetric: 'weight', showChart: true,
}

describe('availableMetrics', () => {
  it('Gewicht + Wdh. → nur Gewicht', () => {
    expect(availableMetrics(base)).toEqual(['weight'])
  })
  it('Stufe + Zeit (Cardio) → Stufe, Zeit und Gesamtzeit', () => {
    expect(availableMetrics({ load: 'level', tracksReps: false, tracksTime: true })).toEqual(['level', 'time', 'timeSum'])
  })
  it('nur Wdh. (Klimmzüge) → Wdh.', () => {
    expect(availableMetrics({ load: 'none', tracksReps: true, tracksTime: false })).toEqual(['reps'])
  })
  it('nur Zeit (Plank) → Zeit', () => {
    expect(defaultChartMetric({ load: 'none', tracksReps: false, tracksTime: true })).toBe('time')
  })
})

describe('hasValidMeasures', () => {
  it('Gewicht ohne Wdh. und Zeit ist ungültig', () => {
    expect(hasValidMeasures({ load: 'weight', tracksReps: false, tracksTime: false })).toBe(false)
  })
})

describe('normalizeExercise', () => {
  it('setzt "pro Hantel" zurück, wenn kein Gewicht erfasst wird', () => {
    const ex = normalizeExercise({ ...base, load: 'level', perDumbbell: true })
    expect(ex.perDumbbell).toBe(false)
    expect(ex.chartMetric).toBe('level')
  })
  it('behält eine gültige Metrik', () => {
    const ex = normalizeExercise({ ...base, load: 'level', tracksTime: true, chartMetric: 'time' })
    expect(ex.chartMetric).toBe('time')
  })
  it('trimmt Name und Notiz', () => {
    expect(normalizeExercise({ ...base, name: '  Dips ', note: ' eng ' })).toMatchObject({ name: 'Dips', note: 'eng' })
  })
})

describe('measureSummary', () => {
  it('zeigt kg/Hantel bei Kurzhanteln', () => {
    expect(measureSummary({ ...base, perDumbbell: true })).toBe('kg/Hantel · Wdh.')
  })
})

describe('searchKey', () => {
  it('ignoriert Groß-/Kleinschreibung und Umlaut-Punkte', () => {
    expect(searchKey('Rückenstrecker')).toContain(searchKey('ruck'))
    expect(searchKey('Rumänisches')).toContain('ruman')
  })
})

describe('Startliste', () => {
  const seed = buildSeedExercises(0)
  // Ursprünglich ca. 35–45; mit Bizeps/Trizeps (Version 2) kamen 5 Übungen dazu.
  it('hat 35–55 Einträge mit eindeutigen IDs', () => {
    expect(seed.length).toBeGreaterThanOrEqual(35)
    expect(seed.length).toBeLessThanOrEqual(55)
    expect(new Set(seed.map((e) => e.id)).size).toBe(seed.length)
  })
  it('jede Übung hat gültige Messwerte und eine passende Graph-Metrik', () => {
    for (const e of seed) {
      expect(hasValidMeasures(e), e.name).toBe(true)
      expect(availableMetrics(e), e.name).toContain(e.chartMetric)
      if (e.perDumbbell) expect(e.load, e.name).toBe('weight')
    }
  })
})
