import type { Category, ChartMetric, Exercise } from './db'

export const CATEGORIES: Category[] = ['Brust', 'Rücken', 'Beine', 'Schultern', 'Bizeps', 'Trizeps', 'Bauch', 'Cardio']

export const METRIC_LABELS: Record<ChartMetric, string> = {
  weight: 'Gewicht',
  level: 'Stufe',
  time: 'Zeit',
  timeSum: 'Gesamtzeit',
  reps: 'Wdh.',
}

type Measures = Pick<Exercise, 'load' | 'tracksReps' | 'tracksTime'>

/** Welche Graph-Metriken für diese Übung sinnvoll sind (Reihenfolge = Priorität). */
export function availableMetrics(ex: Measures): ChartMetric[] {
  const m: ChartMetric[] = []
  if (ex.load === 'weight') m.push('weight')
  if (ex.load === 'level') m.push('level')
  if (ex.tracksTime) m.push('time', 'timeSum')
  // Wiederholungen als Graph nur bei Übungen ohne Gewicht/Stufe (siehe Spec).
  if (ex.tracksReps && ex.load === 'none') m.push('reps')
  return m
}

export function defaultChartMetric(ex: Measures): ChartMetric {
  return availableMetrics(ex)[0] ?? 'reps'
}

/** Ein Satz braucht immer Wiederholungen oder Zeit – Gewicht/Stufe allein ergibt keinen Sinn. */
export function hasValidMeasures(ex: Measures): boolean {
  return ex.tracksReps || ex.tracksTime
}

/** Bringt abhängige Felder in einen konsistenten Zustand (z. B. nach Ändern des Messtyps). */
export function normalizeExercise(ex: Exercise): Exercise {
  const out = { ...ex, name: ex.name.trim(), note: ex.note.trim() }
  if (out.load !== 'weight') out.perDumbbell = false
  if (!availableMetrics(out).includes(out.chartMetric)) out.chartMetric = defaultChartMetric(out)
  return out
}

/** Kurzbeschreibung der Eingabefelder, z. B. "kg/Hantel · Wdh." */
export function measureSummary(ex: Pick<Exercise, 'load' | 'perDumbbell' | 'tracksReps' | 'tracksTime'>): string {
  const parts: string[] = []
  if (ex.load === 'weight') parts.push(ex.perDumbbell ? 'kg/Hantel' : 'kg')
  if (ex.load === 'level') parts.push('Stufe')
  if (ex.tracksReps) parts.push('Wdh.')
  if (ex.tracksTime) parts.push('Zeit')
  return parts.join(' · ')
}

/** Für die Suche: klein, ohne Umlaut-Punkte ("Übung" findet man auch mit "ubung"). */
export function searchKey(s: string): string {
  return s.toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
}

/**
 * Suchwörter: wie searchKey, dazu gilt „ue/ae/oe“ wie „ü/ä/ö“. Bindestriche, Leerzeichen,
 * Klammern usw. trennen nur ("Kurzhantel-Bankdrücken" → ["kurzhantel", "bankdrucken"]).
 */
export function searchWords(s: string): string[] {
  return searchKey(s).replace(/([aou])e/g, '$1').split(/[^a-z0-9]+/).filter(Boolean)
}

/**
 * Wie viele Tippfehler braucht `word`, um irgendwo in `text` vorzukommen?
 * Ein Tippfehler ist ein fehlender, zusätzlicher, falscher oder vertauschter Buchstabe.
 */
export function typoDistance(word: string, text: string): number {
  const n = text.length
  // Zeile 0 ist überall 0: der Treffer darf an jeder Stelle im Text beginnen.
  let before: number[] = new Array(n + 1).fill(0)
  let prev: number[] = new Array(n + 1).fill(0)
  for (let i = 1; i <= word.length; i++) {
    const cur: number[] = [i]
    for (let j = 1; j <= n; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (word[i - 1] === text[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && word[i - 1] === text[j - 2] && word[i - 2] === text[j - 1]) d = Math.min(d, before[j - 2] + 1)
      cur.push(d)
    }
    before = prev
    prev = cur
  }
  return Math.min(...prev)
}

/** Erlaubte Tippfehler je nach Länge: unter 4 Buchstaben keiner, bis 7 einer, sonst zwei. */
export function allowedTypos(length: number): number {
  return length < 4 ? 0 : length < 8 ? 1 : 2
}

/** Kommt jedes Suchwort genau so im Text vor (Reihenfolge, Leerzeichen und Bindestriche egal)? */
function containsAll(words: string[], text: string): boolean {
  const target = searchWords(text).join('')
  return words.every((w) => target.includes(w))
}

/**
 * Tippfehler bis zum Treffer, null = zu weit weg. Geprüft wird die ganze Suche am Stück
 * ("Kurzhantel Bnk") und jedes Wort einzeln ("drükcen bank").
 */
function typoScore(words: string[], text: string): number | null {
  const target = searchWords(text).join('')
  const joined = words.join('')
  const scores: number[] = []
  const whole = typoDistance(joined, target)
  if (whole <= allowedTypos(joined.length)) scores.push(whole)
  const each = words.map((w) => typoDistance(w, target))
  if (each.every((d, i) => d <= allowedTypos(words[i].length))) scores.push(each.reduce((a, b) => a + b, 0))
  return scores.length > 0 ? Math.min(...scores) : null
}

/**
 * Übungen zur Suche, jeweils mit Abstand (0 = genauer Treffer, sonst Anzahl der Tippfehler).
 * Genaue Treffer im Namen oder in der Notiz gehen vor: Nur wenn es keinen gibt, kommen
 * ähnliche Namen (Tippfehler) – sonst fände „Bank“ auch „Laufband“. Von den ähnlichen nur
 * die, die höchstens einen Tippfehler schlechter sind als der beste. Ohne Suchtext: alle.
 */
export function searchExercises<T extends { name: string; note?: string }>(items: T[], query: string): { item: T; score: number }[] {
  const words = searchWords(query)
  if (words.length === 0) return items.map((item) => ({ item, score: 0 }))
  const exact = items.filter((e) => containsAll(words, e.name) || (!!e.note && containsAll(words, e.note)))
  if (exact.length > 0) return exact.map((item) => ({ item, score: 0 }))
  const similar = items.flatMap((item) => {
    const score = typoScore(words, item.name)
    return score === null ? [] : [{ item, score }]
  })
  const best = Math.min(...similar.map((h) => h.score))
  return similar.filter((h) => h.score <= best + 1)
}

export function compareByName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'de')
}
