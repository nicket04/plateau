import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { ensureSeeded } from './seed'
import { blankTemplate, saveTemplate } from './templateStore'
import { addExerciseToWorkout, addSet, createWorkout, getSets, setActiveView, setWorkoutExerciseNote, updateSet } from './workoutStore'
import {
  buildCsv, csvField, exportBackup, formatBackupAge, importBackup, needsBackupReminder, parseBackup, SCHEMA_VERSION, summarizeBackup,
} from './backup'

const DAY = 24 * 60 * 60 * 1000

async function sampleData() {
  await saveTemplate({ ...blankTemplate(), name: 'Push', exerciseIds: ['seed-bankdruecken', 'seed-laufband'] })
  const w = await createWorkout('2026-12-05')
  const bench = await addExerciseToWorkout(w, 'seed-bankdruecken')
  await addSet(bench)
  await addSet(bench)
  const [s1, s2] = await getSets(bench)
  await updateSet(s1.id, { isWarmup: true, weightKg: 40, reps: 12 })
  await updateSet(s2.id, { weightKg: 62.5, reps: 8 })
  await setWorkoutExerciseNote(bench, 'Griff eng; "gut"')
  const run = await addExerciseToWorkout(w, 'seed-laufband')
  await addSet(run)
  const [r1] = await getSets(run)
  await updateSet(r1.id, { level: 8, durationSec: 1800 })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await ensureSeeded()
})

describe('Export/Import-Roundtrip', () => {
  it('stellt alle Daten exakt wieder her', async () => {
    await sampleData()
    const before = await exportBackup()
    const text = JSON.stringify(before)

    // Daten verändern bzw. löschen
    await db.sets.clear()
    await db.exercises.update('seed-bankdruecken', { note: 'geändert' })
    await createWorkout('2026-12-13')
    await setActiveView({ workoutId: 'x' })

    await importBackup(parseBackup(text))
    const after = await exportBackup(new Date(before.exportedAt))
    const sortById = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id))
    for (const table of ['exercises', 'templates', 'workouts', 'workoutExercises', 'sets'] as const) {
      expect(sortById(after.data[table] as { id: string }[]), table).toEqual(sortById(before.data[table] as { id: string }[]))
    }
    expect(await db.meta.get('activeView')).toBeUndefined()
    expect(await db.meta.get('seeded')).toBeDefined()
  })

  it('Export enthält App-Kennung und schemaVersion', async () => {
    const f = await exportBackup()
    expect(f.app).toBe('plateau')
    expect(f.schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('parseBackup', () => {
  const valid = { app: 'plateau', schemaVersion: 2, exportedAt: '2026-12-13T10:00:00Z', data: { exercises: [], templates: [], workouts: [], workoutExercises: [], sets: [] } }
  it('akzeptiert ein gültiges Backup', () => {
    expect(parseBackup(JSON.stringify(valid)).schemaVersion).toBe(2)
  })
  it('wandelt Backups aus Version 1 um (Arme → Bizeps/Trizeps, neue Übungen)', () => {
    const v1 = { ...valid, schemaVersion: 1, data: { ...valid.data, exercises: [
      { id: 'seed-french-press', name: 'French Press', category: 'Arme' },
      { id: 'seed-hammercurls', name: 'Hammercurls', category: 'Arme' },
    ] } }
    const f = parseBackup(JSON.stringify(v1))
    expect(f.schemaVersion).toBe(2)
    expect(f.data.exercises.find((e) => e.id === 'seed-french-press')?.category).toBe('Trizeps')
    expect(f.data.exercises.find((e) => e.id === 'seed-hammercurls')?.category).toBe('Bizeps')
    expect(f.data.exercises.some((e) => e.name === 'Trizeps-Kickbacks')).toBe(true)
  })
  it('lehnt kaputte oder fremde Dateien ab', () => {
    expect(() => parseBackup('kein json')).toThrow('keine gültige JSON')
    expect(() => parseBackup('{"foo":1}')).toThrow('kein Plateau-Backup')
    expect(() => parseBackup(JSON.stringify({ ...valid, schemaVersion: 99 }))).toThrow('neueren App-Version')
    expect(() => parseBackup(JSON.stringify({ ...valid, data: { ...valid.data, sets: [{}] } }))).toThrow('beschädigt (sets)')
    expect(() => parseBackup(JSON.stringify({ ...valid, data: { exercises: [] } }))).toThrow('unvollständig')
  })
})

describe('CSV', () => {
  it('maskiert Sonderzeichen und nutzt Dezimalkomma', () => {
    expect(csvField(62.5)).toBe('62,5')
    expect(csvField('a;b')).toBe('"a;b"')
    expect(csvField('sagt "hi"')).toBe('"sagt ""hi"""')
    expect(csvField(undefined)).toBe('')
  })
  it('eine Zeile pro Satz mit allen Spalten', async () => {
    await sampleData()
    const csv = buildCsv((await exportBackup()).data)
    expect(csv.startsWith('﻿')).toBe(true)
    const lines = csv.slice(1).trim().split('\r\n')
    expect(lines).toEqual([
      'Datum;Übung;Satz-Nr.;Aufwärmsatz;Gewicht (kg);Stufe;Wdh.;Zeit;Notiz',
      '2026-12-05;Bankdrücken;1;ja;40;;12;;"Griff eng; ""gut"""',
      '2026-12-05;Bankdrücken;2;nein;62,5;;8;;"Griff eng; ""gut"""',
      '2026-12-05;Laufband;1;nein;;8;;30:00;',
    ])
  })
})

describe('Backup-Erinnerung', () => {
  const now = Date.UTC(2026, 11, 13)
  it('nur wenn es Trainings gibt', () => {
    expect(needsBackupReminder(undefined, 0, now)).toBe(false)
    expect(needsBackupReminder(undefined, 3, now)).toBe(true)
  })
  it('nach mehr als 14 Tagen', () => {
    expect(needsBackupReminder(now - 14 * DAY, 3, now)).toBe(false)
    expect(needsBackupReminder(now - 15 * DAY, 3, now)).toBe(true)
  })
  it('Alter als Text', () => {
    expect(formatBackupAge(undefined, now)).toBe('noch keins')
    expect(formatBackupAge(now - 1000, now)).toBe('heute')
    expect(formatBackupAge(now - DAY, now)).toBe('vor 1 Tag')
    expect(formatBackupAge(now - 20 * DAY, now)).toBe('vor 20 Tagen')
  })
})

describe('summarizeBackup', () => {
  it('Einzahl und Mehrzahl', () => {
    const f = parseBackup(JSON.stringify({
      app: 'plateau', schemaVersion: 2, exportedAt: '2026-12-13T10:00:00Z',
      data: { exercises: [{ id: 'a' }, { id: 'b' }], templates: [{ id: 't' }], workouts: [{ id: 'w' }], workoutExercises: [], sets: [] },
    }))
    expect(summarizeBackup(f)).toBe('Backup vom 13.12.2026: 1 Training, 2 Übungen, 1 Vorlage')
  })
})
