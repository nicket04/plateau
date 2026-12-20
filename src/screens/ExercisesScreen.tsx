import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Screen } from '../components/Screen'
import { directionFor, navigate } from '../nav'
import { ExerciseBrowser, type CategoryFilter } from '../components/ExerciseBrowser'
import { ExerciseEditor } from './ExerciseEditor'
import { ExerciseDetail } from './ExerciseDetail'

type View = { name: 'list' } | { name: 'detail'; id: string } | { name: 'edit'; id: string } | { name: 'new' }

/** Übungen-Tab: Liste → Detailseite (Graph) → Bearbeiten. */
export function ExercisesScreen() {
  // useLiveQuery liest aus der Datenbank und aktualisiert die Ansicht automatisch bei Änderungen.
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  // Suche und Kategorie der Liste – bleiben erhalten, wenn man eine Übung öffnet und zurückkommt.
  const [filter, setFilter] = useState<CategoryFilter>('Alle')
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [view, setView] = useState<View>({ name: 'list' })

  // Scroll-Position der Liste merken, wenn man sie verlässt.
  const scrollY = useRef(0)
  const depth = (v: View) => ({ list: 0, detail: 1, edit: 2, new: 2 })[v.name]
  function go(next: View) {
    if (view.name === 'list') scrollY.current = window.scrollY
    navigate(directionFor(depth(view), depth(next)), () => {
      setView(next)
      if (next.name !== 'list') window.scrollTo(0, 0)
    })
  }
  useLayoutEffect(() => {
    if (view.name === 'list') window.scrollTo(0, scrollY.current)
  }, [view.name])

  const archivedCount = exercises?.filter((e) => e.archived).length ?? 0

  if (view.name === 'detail') {
    return (
      <ExerciseDetail
        key={view.id}
        exerciseId={view.id}
        onBack={() => go({ name: 'list' })}
        onEdit={() => go({ name: 'edit', id: view.id })}
      />
    )
  }

  if (view.name === 'edit' || view.name === 'new') {
    const existing = view.name === 'edit' ? exercises?.find((e) => e.id === view.id) : undefined
    if (view.name === 'edit' && !existing) return null // lädt noch
    return (
      <ExerciseEditor
        key={view.name === 'edit' ? view.id : 'new'}
        exercise={existing}
        defaultCategory={filter === 'Alle' ? 'Brust' : filter}
        onClose={async (saved) => {
          if (view.name === 'new') return go(saved ? { name: 'detail', id: saved.id } : { name: 'list' })
          // Nach Löschen gibt es die Übung nicht mehr → zurück zur Liste.
          const stillThere = await db.exercises.get(view.id)
          go(
            stillThere && !(stillThere.archived && !existing?.archived)
              ? { name: 'detail', id: view.id }
              : { name: 'list' },
          )
        }}
      />
    )
  }

  return (
    <Screen
      title={showArchived ? 'Archiv' : 'Übungen'}
      onBack={showArchived ? () => navigate('back', () => setShowArchived(false)) : undefined}
      backLabel="Übungen"
      action={
        !showArchived && (
          <button className="header-btn icon" onClick={() => go({ name: 'new' })} aria-label="Neue Übung">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )
      }
    >
      <ExerciseBrowser
        key={showArchived ? 'archive' : 'active'}
        exercises={exercises?.filter((e) => e.archived === showArchived)}
        onPick={(e) => go({ name: 'detail', id: e.id })}
        // Das Archiv hat eine eigene, frische Suche.
        {...(!showArchived && {
          initialFilter: filter,
          initialQuery: query,
          onFilterChange: setFilter,
          onQueryChange: setQuery,
        })}
        emptyText={showArchived ? 'Keine archivierten Übungen.' : 'Keine Übung gefunden.'}
      />

      {!showArchived && archivedCount > 0 && (
        <button
          className="btn-secondary"
          onClick={() =>
            navigate('forward', () => {
              setShowArchived(true)
              window.scrollTo(0, 0)
            })
          }
        >
          Archivierte Übungen ({archivedCount})
        </button>
      )}
    </Screen>
  )
}
