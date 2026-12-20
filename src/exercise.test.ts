import { describe, expect, it } from 'vitest'
import type { Exercise } from './db'
import {
  availableMetrics, defaultChartMetric, hasValidMeasures, measureSummary, normalizeExercise, searchExercises, searchKey, typoDistance,
} from './exercise'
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

describe('Übungssuche', () => {
  const seed = buildSeedExercises(0)
  const names = (query: string) => searchExercises(seed, query).map((h) => h.item.name)

  it('Bindestrich und Leerzeichen sind egal', () => {
    expect(names('Kurzhantel Bankdrücken')).toEqual(['Kurzhantel-Bankdrücken'])
    expect(names('kurzhantelbankdrücken')).toEqual(['Kurzhantel-Bankdrücken'])
    expect(names('face pulls')).toEqual(['Face Pulls'])
    expect(names('Facepulls')).toEqual(['Face Pulls'])
  })
  it('„ue“ statt „ü“ und Reihenfolge der Wörter sind egal', () => {
    expect(names('Schraegbankdruecken')).toEqual(['Schrägbankdrücken'])
    expect(names('bank kurzhantel')).toEqual(['Kurzhantel-Bankdrücken'])
  })
  it('verzeiht Tippfehler: vertauscht, vergessen, zu viel, falsch', () => {
    expect(names('Bnakdrücken')).toContain('Bankdrücken')
    expect(names('Kreuzhebn')).toEqual(['Kreuzheben', 'Rumänisches Kreuzheben'])
    expect(names('Butterfly-Maschiene')).toEqual(['Butterfly-Maschine'])
    expect(names('Bicepscurls')).toContain('Bizepscurls (Kurzhantel)')
    expect(names('Kurzhantel Bnk')).toEqual(['Kurzhantel-Bankdrücken'])
  })
  it('genaue Treffer gehen vor: „Bank“ findet nicht „Laufband“', () => {
    const hits = searchExercises(seed, 'Bank')
    expect(hits.map((h) => h.item.name)).toEqual(['Bankdrücken', 'Kurzhantel-Bankdrücken', 'Schrägbankdrücken'])
    expect(hits.every((h) => h.score === 0)).toBe(true)
  })
  it('kurze Wörter und Unsinn finden nichts Ähnliches', () => {
    expect(names('Dpi')).toEqual([])
    expect(names('xyzxyz')).toEqual([])
  })
  it('findet auch über die Notiz, ohne Suchtext alles', () => {
    const own = [{ ...base, name: 'Latzug eng', note: 'Sitzhöhe 4' }]
    expect(searchExercises(own, 'sitzhohe').length).toBe(1)
    expect(searchExercises(seed, '  ').length).toBe(seed.length)
  })
  it('typoDistance zählt Tippfehler bis zum besten Stück im Text', () => {
    expect(typoDistance('bank', 'kurzhantelbankdrucken')).toBe(0)
    expect(typoDistance('bnak', 'bankdrucken')).toBe(1)
    expect(typoDistance('kreuzhebn', 'rumanischeskreuzheben')).toBe(1)
    expect(typoDistance('xyz', 'bankdrucken')).toBe(3)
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
