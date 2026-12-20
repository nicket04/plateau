// Reine Funktionen ohne Datenbank-Zugriff – dadurch leicht testbar.
import type { Exercise, Workout, WorkoutSet } from './db'

export type SetValues = Pick<WorkoutSet, 'weightKg' | 'level' | 'reps' | 'durationSec'>

// ---------- Zahlen & Zeiten ----------

const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

/** 62.5 → "62,5" */
export function formatNumber(n: number | undefined): string {
  return n == null ? '–' : nf.format(n)
}

/**
 * Liest eine Kommazahl ("22,5" oder "22.5").
 * Rückgabe: Zahl, undefined bei leerer Eingabe, null bei ungültiger Eingabe.
 */
export function parseDecimal(s: string): number | undefined | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return undefined
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return null
  return Number(t)
}

export function parseInteger(s: string): number | undefined | null {
  const t = s.trim()
  if (t === '') return undefined
  if (!/^\d+$/.test(t)) return null
  return Number(t)
}

/** 90 → "1:30" (Minuten dürfen über 59 gehen: 3600 → "60:00") */
export function formatDuration(sec: number | undefined): string {
  if (sec == null) return '–'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Zeiteingabe wie an der Mikrowelle: Ziffern werden von rechts aufgefüllt.
 * "130" → 1:30 (90 s), "3000" → 30:00, "45" → 0:45. Alles außer Ziffern wird ignoriert.
 */
export function durationFromInput(raw: string): number | undefined {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '').slice(-5)
  if (digits === '') return undefined
  const sec = Number(digits.slice(-2))
  const min = Number(digits.slice(0, -2) || '0')
  return min * 60 + sec
}

// ---------- Datum ----------

/** Heutiges Datum als YYYY-MM-DD in lokaler Zeit (nicht UTC!). */
export function todayISO(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** "2026-12-05" → "05.12." (im aktuellen Jahr) bzw. "05.12.25" */
export function formatDateShort(iso: string, today = todayISO()): string {
  const [y, m, d] = iso.split('-')
  return y === today.slice(0, 4) ? `${d}.${m}.` : `${d}.${m}.${y.slice(2)}`
}

/** "2026-12-12" → "Samstag, 12. Dezember 2026" */
export function formatDateLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

/** "2026-12-12" → "Sa, 12.12." */
export function formatDateWeekday(iso: string, today = todayISO()): string {
  const [y, m, d] = iso.split('-').map(Number)
  const wd = new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')
  return `${wd}, ${formatDateShort(iso, today)}`
}

/** "2026-12-12" → "Dezember 2026" */
export function formatMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
}

/** Trainings neueste zuerst: nach Datum, bei gleichem Datum nach Anlegezeit. */
export function compareWorkoutsNewestFirst(a: Pick<Workout, 'date' | 'createdAt'>, b: Pick<Workout, 'date' | 'createdAt'>): number {
  return a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1
}

/** Gruppiert (bereits sortierte) Einträge nach Monat, Reihenfolge bleibt erhalten. */
export function groupByMonth<T>(items: T[], dateOf: (item: T) => string): { month: string; items: T[] }[] {
  const groups: { month: string; items: T[] }[] = []
  for (const item of items) {
    const month = dateOf(item).slice(0, 7)
    const last = groups[groups.length - 1]
    if (last?.month === month) last.items.push(item)
    else groups.push({ month, items: [item] })
  }
  return groups
}

// ---------- Sätze ----------

/** Satz als Text, z. B. "60 kg × 10", "20 kg/Hantel × 10", "Stufe 8 · 30:00", "12 Wdh.", "1:30 min" */
export function formatSet(ex: Pick<Exercise, 'load' | 'perDumbbell' | 'tracksReps' | 'tracksTime'>, s: SetValues): string {
  const load =
    ex.load === 'weight' ? `${formatNumber(s.weightKg)} ${ex.perDumbbell ? 'kg/Hantel' : 'kg'}`
    : ex.load === 'level' ? `Stufe ${formatNumber(s.level)}`
    : ''
  const reps = !ex.tracksReps ? '' : load ? `× ${formatNumber(s.reps)}` : `${formatNumber(s.reps)} Wdh.`
  const main = [load, reps].filter(Boolean).join(' ')
  if (!ex.tracksTime) return main
  const time = formatDuration(s.durationSec)
  return main ? `${main} · ${time}` : `${time} min`
}

/** Nur die Werte, die zum Messtyp der Übung gehören. */
export function relevantValues(ex: Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>, s: SetValues): SetValues {
  const out: SetValues = {}
  if (ex.load === 'weight' && s.weightKg != null) out.weightKg = s.weightKg
  if (ex.load === 'level' && s.level != null) out.level = s.level
  if (ex.tracksReps && s.reps != null) out.reps = s.reps
  if (ex.tracksTime && s.durationSec != null) out.durationSec = s.durationSec
  return out
}

/**
 * Werte für einen neuen Satz:
 * - gibt es heute schon einen Arbeitssatz → dessen Werte (der letzte)
 * - sonst → erster Arbeitssatz vom letzten Mal
 * - sonst → leer
 * Aufwärmsätze werden nie als Vorlage genommen.
 */
export function prefillSet(
  ex: Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>,
  currentSets: WorkoutSet[],
  lastSets: WorkoutSet[],
): SetValues {
  const byOrder = (a: WorkoutSet, b: WorkoutSet) => a.order - b.order
  const prevWork = [...currentSets].sort(byOrder).reverse().find((s) => !s.isWarmup)
  const src = prevWork ?? [...lastSets].sort(byOrder).find((s) => !s.isWarmup)
  return src ? relevantValues(ex, src) : {}
}

export function countWorkSets(sets: WorkoutSet[]): number {
  return sets.filter((s) => !s.isWarmup).length
}

// ---------- "Letztes Mal" ----------

/** Liegt Training a vor Training b? Gleiches Datum → das früher angelegte zählt als früher. */
export function isEarlier(a: Pick<Workout, 'date' | 'createdAt'>, b: Pick<Workout, 'date' | 'createdAt'>): boolean {
  return a.date < b.date || (a.date === b.date && a.createdAt < b.createdAt)
}

export interface Session {
  workout: Workout
  sets: WorkoutSet[]
}

/**
 * Die letzte Einheit einer Übung vor dem aktuellen Training:
 * andere Trainings, die früher liegen; das neueste davon, das auch Sätze enthält.
 */
export function pickLastSession<S extends Session>(candidates: S[], current: Workout): S | null {
  const earlier = candidates
    .filter((c) => c.workout.id !== current.id && isEarlier(c.workout, current) && c.sets.length > 0)
    .sort((a, b) => (isEarlier(a.workout, b.workout) ? 1 : -1))
  return earlier[0] ?? null
}

/**
 * Das letzte frühere Training mit derselben Vorlage (für die Notiz vom letzten Mal).
 * Freies Training ohne Vorlage → null.
 */
export function pickLastOfTemplate(workouts: Workout[], current: Workout): Workout | null {
  if (!current.templateId) return null
  const earlier = workouts
    .filter((w) => w.id !== current.id && w.templateId === current.templateId && isEarlier(w, current))
    .sort((a, b) => (isEarlier(a, b) ? 1 : -1))
  return earlier[0] ?? null
}

// ---------- Listen ----------

/** Verschiebt ein Element von Position `from` nach `to` (neue Liste, Original bleibt unverändert). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const copy = [...items]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}
