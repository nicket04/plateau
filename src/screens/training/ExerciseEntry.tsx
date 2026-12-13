import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise, type WorkoutSet } from '../../db'
import { measureSummary } from '../../exercise'
import { formatDateShort, formatSet, isEarlier, pickLastSession } from '../../logic'
import { buildCompareRows, compareSet, newBestIds, stepFor, type CompareRow, type Delta, type SetField } from '../../entry'
import {
  addSet, deleteSet, getExerciseSessions, getSets, removeWorkoutExercise, setWorkoutExerciseNote, stepSetValue, updateSet,
} from '../../workoutStore'
import { Screen } from '../../components/Screen'
import { DurationField, NumberField } from '../../components/NumberField'
import { Chevron } from '../../components/ExerciseBrowser'
import { swipeDirection } from '../../home'
import type { NavDirection } from '../../nav'

interface Props {
  workoutExerciseId: string
  onBack: () => void
  /** Zu einer anderen Übung desselben Trainings wechseln ("Nächste Übung", Wischen). */
  onOpen: (workoutExerciseId: string, direction?: NavDirection) => void
}

/**
 * Eingabe für eine Übung im Training:
 * Vergleichstabelle „Satz | Letztes Mal | Heute“, darunter der gewählte Satz groß
 * mit Plus/Minus-Tasten.
 */
export function ExerciseEntry({ workoutExerciseId, onBack, onOpen }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const data = useLiveQuery(async () => {
    const we = await db.workoutExercises.get(workoutExerciseId)
    if (!we) return null
    const [exercise, workout, sets, siblings] = await Promise.all([
      db.exercises.get(we.exerciseId),
      db.workouts.get(we.workoutId),
      getSets(we.id),
      db.workoutExercises.where('workoutId').equals(we.workoutId).sortBy('order'),
    ])
    if (!exercise || !workout) return null
    const sessions = await getExerciseSessions(exercise.id)
    const last = pickLastSession(sessions, workout)
    // Alle Sätze aus früheren Trainings – für den Bestwert-Hinweis
    const earlier = sessions.filter((s) => s.workoutExerciseId !== we.id && isEarlier(s.workout, workout)).flatMap((s) => s.sets)
    const idx = siblings.findIndex((s) => s.id === we.id)
    const next = siblings[idx + 1]
    const prev = siblings[idx - 1]
    const nextExercise = next ? await db.exercises.get(next.exerciseId) : undefined
    const template = workout.templateId ? await db.templates.get(workout.templateId) : undefined
    return {
      we, exercise, sets, last, earlier,
      backLabel: template?.name ?? 'Übersicht',
      next: next && { id: next.id, name: nextExercise?.name ?? 'Nächste Übung' },
      prevId: prev?.id,
      position: { index: idx + 1, total: siblings.length },
    }
  }, [workoutExerciseId])

  // Wischen: nach links → nächste Übung, nach rechts → vorige Übung (bei der ersten: zur Übersicht).
  const swipe = useRef<{ next?: () => void; prev?: () => void }>({})
  swipe.current = {
    next: data?.next ? () => onOpen(data.next!.id, 'forward') : undefined,
    prev: data ? (data.prevId ? () => onOpen(data.prevId!, 'back') : onBack) : undefined,
  }
  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement
      // Nicht in Eingabefeldern (Text markieren) und nicht auf der Tab-Leiste.
      start = e.touches.length === 1 && !target.closest('input, textarea, .tab-bar')
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
        : null
    }
    const onEnd = (e: TouchEvent) => {
      if (!start) return
      const p = e.changedTouches[0]
      const dir = swipeDirection(p.clientX - start.x, p.clientY - start.y, Date.now() - start.t)
      start = null
      if (dir) swipe.current[dir]?.()
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchend', onEnd, { passive: true })
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchend', onEnd)
    }
  }, [])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Übung" onBack={onBack} backLabel="Übersicht">
        <p className="empty muted">Diese Übung ist nicht mehr im Training.</p>
      </Screen>
    )
  }

  const { we, exercise, sets, last, earlier, next, position, backLabel } = data
  const rows = buildCompareRows(sets, last?.sets ?? [])
  const bests = newBestIds(exercise, sets, earlier)
  const todayRows = rows.filter((r) => r.today)
  // Gewählter Satz: der angetippte, sonst der zuletzt angelegte.
  const active = todayRows.find((r) => r.today!.id === selectedId) ?? todayRows[todayRows.length - 1]

  async function add() {
    const id = await addSet(we.id)
    if (id) setSelectedId(id)
  }

  async function remove() {
    if (sets.length > 0 && !confirm(`„${exercise.name}“ mit ${sets.length} Sätzen aus diesem Training entfernen?`)) return
    await removeWorkoutExercise(we.id)
    onBack()
  }

  return (
    <Screen
      title={exercise.name}
      onBack={onBack}
      backLabel={backLabel}
      action={position.total > 1 && (
        <span className="header-meta" aria-label={`Übung ${position.index} von ${position.total}, wischen zum Wechseln`}>
          {position.index} von {position.total}
        </span>
      )}
    >
      <div className="stack">
        <ExerciseNote exercise={exercise} />

        {rows.length > 0 ? (
          <CompareTable
            exercise={exercise}
            rows={rows}
            activeId={active?.today?.id}
            bests={bests}
            lastDate={last ? formatDateShort(last.workout.date) : undefined}
            onSelect={setSelectedId}
          />
        ) : (
          <p className="muted entry-empty">Noch keine frühere Einheit. Leg los mit dem ersten Satz.</p>
        )}

        {active?.today && (
          <SetEditor key={active.today.id} exercise={exercise} row={active} set={active.today} isBest={bests.has(active.today.id)} />
        )}

        <button className="btn-primary btn-large" onClick={add}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Satz hinzufügen
        </button>

        <TodayNote workoutExerciseId={we.id} initial={we.note ?? ''} />

        {next ? (
          <button className="next-btn" onClick={() => onOpen(next.id, 'forward')}>
            <span className="list-item-main">
              <small>Nächste Übung</small>
              <span className="next-name">{next.name}</span>
            </span>
            <Chevron />
          </button>
        ) : (
          <button className="btn-secondary" onClick={onBack}>
            Zur Übersicht
          </button>
        )}
        <button className="btn-secondary danger" onClick={remove}>
          Aus Training entfernen
        </button>
      </div>
    </Screen>
  )
}

/** Veränderung gegenüber dem letzten Mal als kleiner Text („+1 Wdh.“). */
function DeltaText({ delta }: { delta: Delta | null }) {
  if (!delta) return null
  return <span className={`delta ${delta.tone}`}>{delta.text}</span>
}

/** Nur Arbeitssätze werden verglichen – bei Aufwärmsätzen wäre das nur Rauschen. */
/** Neuer Bestwert: besser als jeder Satz aus früheren Trainings. */
function BestTag() {
  return <span className="best-tag">Bestwert</span>
}

function rowDelta(ex: Exercise, row: CompareRow): Delta | null {
  return row.today && row.last && !row.isWarmup ? compareSet(ex, row.today, row.last) : null
}

/** Vergleichstabelle: jede Zeile ein Satz, links das letzte Mal, rechts heute. */
function CompareTable({ exercise, rows, activeId, bests, lastDate, onSelect }: {
  exercise: Exercise
  rows: CompareRow[]
  activeId?: string
  bests: Set<string>
  lastDate?: string
  onSelect: (id: string) => void
}) {
  return (
    <section className="card compare" aria-label="Sätze im Vergleich zum letzten Mal">
      <div className="compare-grid compare-head">
        <span>Satz</span>
        <span>
          Letztes Mal
          {lastDate && <small>{lastDate}</small>}
        </span>
        <span>Heute</span>
      </div>
      {rows.map((row) => {
        const ring = <span className={ringClass(row, row.today?.id === activeId)}>{row.label}</span>
        const lastText = row.last ? formatSet(exercise, row.last) : '–'
        if (!row.today) {
          return (
            <div key={row.key} className="compare-grid compare-row open">
              {ring}
              <span className={row.isWarmup ? 'compare-last warmup' : 'compare-last'}>{lastText}</span>
              <span className="compare-today none">–</span>
            </div>
          )
        }
        const selected = row.today.id === activeId
        return (
          <button
            key={row.key}
            className={selected ? 'compare-grid compare-row selected' : 'compare-grid compare-row'}
            onClick={() => onSelect(row.today!.id)}
            aria-pressed={selected}
          >
            {ring}
            <span className={row.isWarmup ? 'compare-last warmup' : 'compare-last'}>{lastText}</span>
            <span className={row.isWarmup ? 'compare-today warmup' : 'compare-today'}>
              {formatSet(exercise, row.today)}
              {bests.has(row.today.id) ? <BestTag /> : <DeltaText delta={rowDelta(exercise, row)} />}
            </span>
          </button>
        )
      })}
    </section>
  )
}

function ringClass(row: CompareRow, selected: boolean): string {
  if (selected) return 'ring active'
  if (!row.today) return 'ring open'
  return row.isWarmup ? 'ring warmup' : 'ring'
}

/** Der gewählte Satz groß: je Wert ein Feld mit Minus/Plus-Tasten, Aufwärmen-Schalter, Löschen. */
function SetEditor({ exercise: ex, row, set: s, isBest }: { exercise: Exercise; row: CompareRow; set: WorkoutSet; isBest: boolean }) {
  const save = (patch: Parameters<typeof updateSet>[1]) => updateSet(s.id, patch)
  const stepOf = (field: SetField) => stepFor(ex, field, s[field])
  const step = (field: SetField) => (dir: 1 | -1) => stepSetValue(s.id, field, stepOf(field), dir)
  const kg = (n: number) => String(n).replace('.', ',')

  return (
    <section className="card set-editor" aria-label={row.isWarmup ? 'Aufwärmsatz bearbeiten' : `Satz ${row.label} bearbeiten`}>
      <div className="editor-head">
        <span className="editor-title">
          <span>
            {row.isWarmup ? 'Aufwärmsatz' : `Satz ${row.label}`}
            {isBest && <BestTag />}
          </span>
          <small>{row.last ? `letztes Mal ${formatSet(ex, row.last)}` : 'kein Satz zum Vergleichen'}</small>
        </span>
        <button
          type="button"
          className={s.isWarmup ? 'chip-toggle on' : 'chip-toggle'}
          aria-pressed={s.isWarmup}
          onClick={() => save({ isWarmup: !s.isWarmup })}
        >
          Aufwärmen
        </button>
        <button className="icon-btn" onClick={() => deleteSet(s.id)} aria-label="Satz löschen">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </button>
      </div>

      <div className="wells">
        {ex.load === 'weight' && (
          <Well name={ex.perDumbbell ? 'Pro Hantel' : 'Gewicht'} step={`± ${kg(stepOf('weightKg'))}`} onStep={step('weightKg')}>
            <NumberField fit decimal name="Gewicht" label="kg" value={s.weightKg} onCommit={(v) => save({ weightKg: v })} />
          </Well>
        )}
        {ex.load === 'level' && (
          <Well name="Stufe" step="± 1" onStep={step('level')}>
            <NumberField fit name="Stufe" label="" value={s.level} onCommit={(v) => save({ level: v })} />
          </Well>
        )}
        {ex.tracksReps && (
          <Well name="Wiederholungen" step="± 1" onStep={step('reps')}>
            <NumberField fit name="Wiederholungen" label="Wdh." value={s.reps} onCommit={(v) => save({ reps: v })} />
          </Well>
        )}
        {ex.tracksTime && (
          <Well name="Zeit" step={`± ${stepOf('durationSec')} s`} onStep={step('durationSec')}>
            <DurationField fit name="Zeit" label="" value={s.durationSec} onCommit={(v) => save({ durationSec: v })} />
          </Well>
        )}
      </div>
    </section>
  )
}

/** Ein Wert groß, darunter Minus und Plus als Tasten. */
function Well({ name, step, onStep, children }: { name: string; step: string; onStep: (dir: 1 | -1) => void; children: ReactNode }) {
  return (
    <div className="well">
      <div className="well-head">
        <span>{name}</span>
        <span>{step}</span>
      </div>
      {children}
      <div className="keys">
        <button type="button" className="key" onClick={() => onStep(-1)} aria-label={`${name} verringern`}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12h14" /></svg>
        </button>
        <button type="button" className="key" onClick={() => onStep(1)} aria-label={`${name} erhöhen`}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
    </div>
  )
}

/** Zeile unter dem Titel (Kategorie, Messgrößen, „Notiz“) und die dauerhafte Notiz der Übung (z. B. Sitzhöhe). */
function ExerciseNote({ exercise }: { exercise: Exercise }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(exercise.note)

  return (
    <>
      <div className="entry-sub">
        <span className="muted">{[exercise.category, measureSummary(exercise)].filter(Boolean).join(' · ')}</span>
        {!editing && (
          <button className="text-btn" onClick={() => setEditing(true)}>
            {exercise.note ? 'Notiz ändern' : 'Notiz'}
          </button>
        )}
      </div>
      {editing ? (
        <textarea
          className="input"
          rows={2}
          autoFocus
          value={text}
          placeholder="z. B. Sitzhöhe 4, Griff eng"
          onChange={(e) => setText(e.target.value)}
          onBlur={async () => {
            await db.exercises.update(exercise.id, { note: text.trim() })
            setEditing(false)
          }}
        />
      ) : (
        exercise.note && (
          <button className="exercise-note" onClick={() => setEditing(true)}>
            {exercise.note}
          </button>
        )
      )}
    </>
  )
}

/** Notiz nur für die heutige Einheit. Wird bei jeder Änderung gespeichert. */
function TodayNote({ workoutExerciseId, initial }: { workoutExerciseId: string; initial: string }) {
  const [text, setText] = useState(initial)
  return (
    <label className="field">
      <span>Notiz zu heute</span>
      <textarea
        className="input"
        rows={2}
        value={text}
        placeholder="optional"
        onChange={(e) => {
          setText(e.target.value)
          void setWorkoutExerciseNote(workoutExerciseId, e.target.value)
        }}
      />
    </label>
  )
}
