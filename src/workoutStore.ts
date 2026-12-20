// Alle Schreib-/Lesezugriffe rund um Trainings. Jede Änderung wird sofort gespeichert.
import { db, newId, type Workout, type WorkoutSet } from './db'
import { pickLastOfTemplate, pickLastSession, prefillSet, todayISO, type Session, type SetValues } from './logic'
import type { ExerciseSession } from './chart'
import { applyStep, type SetField } from './entry'
import { recentExerciseIds } from './home'

// ---------- Aktive Ansicht (damit die App nach einem Neustart dort weitermacht) ----------

export interface ActiveView {
  workoutId: string
  workoutExerciseId?: string
}

export async function getActiveView(): Promise<ActiveView | undefined> {
  return (await db.meta.get('activeView'))?.value as ActiveView | undefined
}

export async function setActiveView(view: ActiveView | undefined): Promise<void> {
  if (view) await db.meta.put({ key: 'activeView', value: view })
  else await db.meta.delete('activeView')
}

// ---------- Trainings ----------

export async function createWorkout(date = todayISO(), templateId?: string): Promise<string> {
  const w: Workout = { id: newId(), date, createdAt: Date.now() }
  if (templateId) w.templateId = templateId
  await db.workouts.add(w)
  return w.id
}

export async function setWorkoutDate(id: string, date: string): Promise<void> {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) await db.workouts.update(id, { date })
}

/** Löscht ein Training mit allen Übungen und Sätzen. */
export async function deleteWorkout(id: string): Promise<void> {
  await db.transaction('rw', [db.workouts, db.workoutExercises, db.sets, db.meta], async () => {
    const weIds = await db.workoutExercises.where('workoutId').equals(id).primaryKeys()
    await db.sets.where('workoutExerciseId').anyOf(weIds).delete()
    await db.workoutExercises.bulkDelete(weIds)
    await db.workouts.delete(id)
    // War es das offene Training im Training-Tab, dort nicht mehr dahin zurückspringen.
    const active = (await db.meta.get('activeView'))?.value as ActiveView | undefined
    if (active?.workoutId === id) await db.meta.delete('activeView')
  })
}

/**
 * Ein Training ohne einen einzigen Satz enthält keine Daten (z. B. versehentlich gestartet).
 * Beim Schließen wird es samt seiner leeren Übungen entfernt.
 */
/** Löscht ein Training ohne Sätze – außer es hat eine Notiz (die soll nicht verloren gehen). */
export async function deleteWorkoutIfEmpty(id: string): Promise<void> {
  const weIds = await db.workoutExercises.where('workoutId').equals(id).primaryKeys()
  const setCount = await db.sets.where('workoutExerciseId').anyOf(weIds).count()
  const note = (await db.workouts.get(id))?.note?.trim()
  if (setCount === 0 && !note) await deleteWorkout(id)
}

/** Notiz zum ganzen Training speichern (bei jeder Änderung). */
export async function setWorkoutNote(id: string, note: string): Promise<void> {
  await db.workouts.update(id, { note })
}

// ---------- Übungen im Training ----------

/** Fügt eine Übung hinten an. Ist sie schon drin, wird die vorhandene zurückgegeben. */
export async function addExerciseToWorkout(workoutId: string, exerciseId: string): Promise<string> {
  return db.transaction('rw', db.workoutExercises, async () => {
    const existing = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    const same = existing.find((we) => we.exerciseId === exerciseId)
    if (same) return same.id
    const order = Math.max(-1, ...existing.map((we) => we.order)) + 1
    const id = newId()
    await db.workoutExercises.add({ id, workoutId, exerciseId, order })
    return id
  })
}

export async function removeWorkoutExercise(id: string): Promise<void> {
  await db.transaction('rw', db.workoutExercises, db.sets, async () => {
    await db.sets.where('workoutExerciseId').equals(id).delete()
    await db.workoutExercises.delete(id)
  })
}

export async function setWorkoutExerciseNote(id: string, note: string): Promise<void> {
  await db.workoutExercises.update(id, { note })
}

// ---------- Sätze ----------

export async function getSets(workoutExerciseId: string): Promise<WorkoutSet[]> {
  const sets = await db.sets.where('workoutExerciseId').equals(workoutExerciseId).toArray()
  return sets.sort((a, b) => a.order - b.order)
}

/** Alle Einheiten einer Übung (jedes Training, in dem sie vorkommt) mit ihren Sätzen. */
export async function getExerciseSessions(exerciseId: string): Promise<ExerciseSession[]> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  if (wes.length === 0) return []
  const [workouts, allSets] = await Promise.all([
    db.workouts.bulkGet(wes.map((we) => we.workoutId)),
    db.sets.where('workoutExerciseId').anyOf(wes.map((we) => we.id)).toArray(),
  ])
  return wes.flatMap((we, i) => {
    const workout = workouts[i]
    if (!workout) return []
    const sets = allSets.filter((s) => s.workoutExerciseId === we.id).sort((a, b) => a.order - b.order)
    return [{ workout, workoutExerciseId: we.id, note: we.note, sets }]
  })
}

/** Übungen, zuletzt trainierte zuerst (nur Einheiten mit mindestens einem Satz). */
export async function getRecentExerciseIds(limit = 20): Promise<string[]> {
  const [withSets, wes, workouts] = await Promise.all([
    db.sets.orderBy('workoutExerciseId').uniqueKeys(),
    db.workoutExercises.toArray(),
    db.workouts.toArray(),
  ])
  const used = new Set(withSets.map(String))
  const byId = new Map(workouts.map((w) => [w.id, w]))
  const uses = wes.flatMap((we) => {
    const workout = byId.get(we.workoutId)
    return used.has(we.id) && workout ? [{ exerciseId: we.exerciseId, workout }] : []
  })
  return recentExerciseIds(uses, limit)
}

/** Letzte Einheit dieser Übung vor dem gegebenen Training (siehe pickLastSession). */
export async function getLastSession(exerciseId: string, current: Workout): Promise<Session | null> {
  const sessions = await getExerciseSessions(exerciseId)
  return pickLastSession(sessions, current)
}

/**
 * Notiz vom letzten Training mit derselben Vorlage. „Letztes Mal“ ist das neueste frühere
 * Training dieser Vorlage, das stattgefunden hat (mit Sätzen oder einer Notiz) –
 * hatte es keine Notiz, gibt es auch keinen Hinweis.
 */
export async function getLastTemplateNote(current: Workout): Promise<{ date: string; note: string } | null> {
  if (!current.templateId) return null
  const same = await db.workouts.filter((w) => w.templateId === current.templateId && w.id !== current.id).toArray()
  if (same.length === 0) return null
  const wes = await db.workoutExercises.where('workoutId').anyOf(same.map((w) => w.id)).toArray()
  const withSets = new Set((await db.sets.where('workoutExerciseId').anyOf(wes.map((we) => we.id)).uniqueKeys()).map(String))
  const happened = new Set(wes.filter((we) => withSets.has(we.id)).map((we) => we.workoutId))
  const last = pickLastOfTemplate(same.filter((w) => happened.has(w.id) || w.note?.trim()), current)
  const note = last?.note?.trim()
  return last && note ? { date: last.date, note } : null
}

/** Neuen, vorbefüllten Satz anlegen. Gibt die id des neuen Satzes zurück. */
export async function addSet(workoutExerciseId: string): Promise<string | undefined> {
  const we = await db.workoutExercises.get(workoutExerciseId)
  if (!we) return
  const [exercise, workout, current] = await Promise.all([
    db.exercises.get(we.exerciseId),
    db.workouts.get(we.workoutId),
    getSets(workoutExerciseId),
  ])
  if (!exercise || !workout) return
  const last = current.some((s) => !s.isWarmup) ? null : await getLastSession(exercise.id, workout)
  const values = prefillSet(exercise, current, last?.sets ?? [])
  const id = newId()
  await db.sets.add({
    id,
    workoutExerciseId,
    order: Math.max(-1, ...current.map((s) => s.order)) + 1,
    isWarmup: false,
    createdAt: Date.now(),
    ...values,
  })
  return id
}

export async function updateSet(id: string, patch: Partial<SetValues & { isWarmup: boolean }>): Promise<void> {
  // Dexie: undefined-Werte entfernen das Feld (leeres Eingabefeld).
  await db.sets.update(id, patch)
}

/**
 * Einen Wert per Plus/Minus verändern. Rechnet direkt in der Datenbank mit dem
 * gespeicherten Wert, damit schnelles Mehrfach-Tippen keinen Schritt verliert.
 */
export async function stepSetValue(id: string, field: SetField, step: number, dir: 1 | -1): Promise<void> {
  await db.sets.where('id').equals(id).modify((s) => {
    s[field] = applyStep(s[field], step, dir)
  })
}

export async function deleteSet(id: string): Promise<void> {
  await db.sets.delete(id)
}
