import { describe, expect, it } from 'vitest'
import type { Exercise } from './db'
import { armCategory, migrateExercisesToV2 } from './migrations'
import { buildSeedExercises } from './seedData'

const ex = (id: string, name: string, category: string): Exercise =>
  ({ ...buildSeedExercises(0)[0], id, name, category: category as Exercise['category'], isCustom: true })

describe('Version 1 → 2: Arme wird Bizeps/Trizeps', () => {
  it('ordnet am Namen zu', () => {
    expect(armCategory('Bizepscurls (Kurzhantel)')).toBe('Bizeps')
    expect(armCategory('Hammercurls')).toBe('Bizeps')
    expect(armCategory('Trizepsdrücken am Kabel')).toBe('Trizeps')
    expect(armCategory('French Press')).toBe('Trizeps')
    expect(armCategory('Skullcrusher')).toBe('Trizeps')
    expect(armCategory('Meine Armübung')).toBe('Bizeps')
  })

  it('stellt nur „Arme“ um, lässt andere Kategorien und Felder in Ruhe', () => {
    const out = migrateExercisesToV2([ex('a', 'French Press', 'Arme'), ex('b', 'Latzug', 'Rücken')], 0)
    expect(out.find((e) => e.id === 'a')).toMatchObject({ category: 'Trizeps', name: 'French Press', isCustom: true })
    expect(out.find((e) => e.id === 'b')?.category).toBe('Rücken')
  })

  it('ergänzt die neuen Übungen, aber keine doppelten', () => {
    const out = migrateExercisesToV2([ex('x', 'trizeps-kickbacks', 'Arme')], 0)
    const names = out.map((e) => e.name)
    expect(names).toContain('Konzentrationscurls')
    expect(names).toContain('Trizepsdrücken am Kabel mit Seil')
    expect(names.filter((n) => n.toLowerCase() === 'trizeps-kickbacks')).toHaveLength(1)
    // zweimal ausführen ändert nichts mehr
    expect(migrateExercisesToV2(out, 0)).toHaveLength(out.length)
  })
})
