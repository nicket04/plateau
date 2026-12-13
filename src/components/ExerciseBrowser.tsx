import { useMemo, useState, type ReactNode } from 'react'
import type { Category, Exercise } from '../db'
import { CATEGORIES, compareByName, measureSummary, searchKey } from '../exercise'

export type CategoryFilter = Category | 'Alle'

interface Props {
  exercises: Exercise[] | undefined
  onPick: (exercise: Exercise) => void
  /** Optional etwas rechts in der Zeile, z. B. ein Häkchen. */
  badge?: (exercise: Exercise) => ReactNode
  emptyText?: string
  /** Wird gemeldet, damit z. B. "Neue Übung" die gewählte Kategorie übernehmen kann. */
  onFilterChange?: (filter: CategoryFilter) => void
  /** Zuletzt benutzte Übungen – erscheinen ganz oben, solange nicht gesucht/gefiltert wird. */
  recent?: Exercise[]
}

/** Suchfeld + Kategorie-Chips + nach Kategorie gruppierte Liste. */
export function ExerciseBrowser({ exercises, onPick, badge, emptyText = 'Keine Übung gefunden.', onFilterChange, recent }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilterState] = useState<CategoryFilter>('Alle')
  const setFilter = (f: CategoryFilter) => {
    setFilterState(f)
    onFilterChange?.(f)
  }

  const groups = useMemo(() => {
    if (!exercises) return []
    const q = searchKey(query.trim())
    const visible = exercises
      .filter((e) => filter === 'Alle' || e.category === filter)
      .filter((e) => !q || searchKey(e.name).includes(q) || searchKey(e.note).includes(q))
    const byCategory = CATEGORIES.map((c) => ({
      key: c,
      title: c as string,
      items: visible.filter((e) => e.category === c).sort(compareByName),
    }))
    const showRecent = !q && filter === 'Alle' && recent && recent.length > 0
    return [...(showRecent ? [{ key: 'recent', title: 'Zuletzt benutzt', items: recent }] : []), ...byCategory].filter(
      (g) => g.items.length > 0,
    )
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
    <svg className="chevron" viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
  )
}
