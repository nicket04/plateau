import { describe, expect, it } from 'vitest'
import { addDays, recentExerciseIds, swipeDirection, weekDays } from './home'

describe('zuletzt benutzte Übungen', () => {
  it('neueste zuerst, ohne Doppelte, begrenzt', () => {
    const uses = [
      { exerciseId: 'a', workout: { date: '2026-12-01', createdAt: 1 } },
      { exerciseId: 'b', workout: { date: '2026-12-10', createdAt: 2 } },
      { exerciseId: 'a', workout: { date: '2026-12-12', createdAt: 3 } },
      { exerciseId: 'c', workout: { date: '2026-12-12', createdAt: 4 } }, // gleicher Tag, später angelegt
    ]
    expect(recentExerciseIds(uses)).toEqual(['c', 'a', 'b'])
    expect(recentExerciseIds(uses, 2)).toEqual(['c', 'a'])
  })
})

describe('Woche', () => {
  it('Montag bis Sonntag, auch über Monats- und Jahresgrenzen', () => {
    expect(weekDays('2026-12-13')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(weekDays('2026-12-30')[0]).toBe('2026-12-28')
    expect(weekDays('2026-12-30')[6]).toBe('2027-01-03')
    expect(weekDays('2026-12-07')[0]).toBe('2026-12-07')
  })
  it('addDays', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2026-03-29', -1)).toBe('2026-03-28') // Zeitumstellung
  })
})

describe('Wischgeste', () => {
  it('waagerecht und weit genug', () => {
    expect(swipeDirection(-120, 10, 250)).toBe('next')
    expect(swipeDirection(120, -20, 250)).toBe('prev')
  })
  it('zu kurz, zu schräg oder zu langsam → nichts', () => {
    expect(swipeDirection(-40, 0, 200)).toBeNull()
    expect(swipeDirection(-100, 80, 200)).toBeNull()
    expect(swipeDirection(-150, 0, 1200)).toBeNull()
  })
})
