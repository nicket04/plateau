import { useMemo, useState, type ReactNode } from 'react'
import type { Category, Exercise } from '../db'
import { CATEGORIES, compareByName, measureSummary, searchExercises, searchWords } from '../exercise'

export type CategoryFilter = Category | 'Alle'

interface Props {
  exercises: Exercise[] | undefined
  onPick: (exercise: Exercise) => void
  /** Optional etwas rechts in der Zeile, z. B. ein Häkchen. */
  badge?: (exercise: Exercise) => ReactNode
  emptyText?: string
  /** Wird gemeldet, damit z. B. "Neue Übung" die gewählte Kategorie übernehmen kann. */
  onFilterChange?: (filter: CategoryFilter) => void
  /** Wird gemeldet, damit die Suche nach dem Öffnen einer Übung erhalten bleibt. */
  onQueryChange?: (query: string) => void
  /** Startwerte, z. B. die Suche von vorhin beim Zurückkommen von einer Übung. */
  initialQuery?: string
  initialFilter?: CategoryFilter
  /** Zuletzt benutzte Übungen – erscheinen ganz oben, solange nicht gesucht/gefiltert wird. */
  recent?: Exercise[]
}

/** Suchfeld + Kategorie-Chips + nach Kategorie gruppierte Liste. */
export function ExerciseBrowser({
  exercises,
  onPick,
  badge,
  emptyText = 'Keine Übung gefunden.',
  onFilterChange,
  onQueryChange,
  initialQuery = '',
  initialFilter = 'Alle',
  recent,
}: Props) {
  const [query, setQueryState] = useState(initialQuery)
  const [filter, setFilterState] = useState<CategoryFilter>(initialFilter)
  const setFilter = (f: CategoryFilter) => {
    setFilterState(f)
    onFilterChange?.(f)
  }
  const setQuery = (q: string) => {
    setQueryState(q)
    onQueryChange?.(q)
  }

  const groups = useMemo(() => {
    if (!exercises) return []
    // Suche verzeiht Tippfehler, fehlende Bindestriche/Leerzeichen und „ue“ statt „ü“ (siehe searchExercises).
    const hits = searchExercises(
      exercises.filter((e) => filter === 'Alle' || e.category === filter),
      query,
    )
    const score = new Map(hits.map((h) => [h.item.id, h.score]))
    const scoreOf = (e: Exercise) => score.get(e.id) ?? 0
    const byCategory = CATEGORIES.map((c) => ({
      key: c,
      title: c as string,
      items: hits
        .map((h) => h.item)
        .filter((e) => e.category === c)
        .sort((a, b) => scoreOf(a) - scoreOf(b) || compareByName(a, b)),
    }))
      .filter((g) => g.items.length > 0)
      // Beste Treffer zuerst; bei gleichem Abstand bleibt die Reihenfolge der Kategorien.
      .sort((a, b) => scoreOf(a.items[0]) - scoreOf(b.items[0]))
    const searching = searchWords(query).length > 0
    const showRecent = !searching && filter === 'Alle' && recent && recent.length > 0
    return [...(showRecent ? [{ key: 'recent', title: 'Zuletzt benutzt', items: recent }] : []), ...byCategory]
  }, [exercises, query, filter, recent])

  return (
    <>
      <div className="list-tools">
        <input
          type="search"
          className="input search"
          placeholder="Suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
        />
        <div className="chips">
          {(['Alle', ...CATEGORIES] as CategoryFilter[]).map((c) => (
            <button key={c} className={c === filter ? 'chip active' : 'chip'} onClick={() => setFilter(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {exercises && groups.length === 0 && <p className="empty muted">{emptyText}</p>}

      {groups.map((g) => (
        <section key={g.key} className="list-group">
          <h2>{g.title}</h2>
          <ul className="list">
            {g.items.map((e) => (
              <li key={e.id}>
                <button className="list-item" onClick={() => onPick(e)}>
                  <span className="list-item-main">
                    <span>{e.name}</span>
                    <small className="muted">
                      {measureSummary(e)}
                      {e.note && ` · ${e.note}`}
                    </small>
                  </span>
                  {badge?.(e) ?? <Chevron />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

export function Chevron() {
  return (
    <svg className="chevron" viewBox="0 0 24 24" aria-hidden>
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}
