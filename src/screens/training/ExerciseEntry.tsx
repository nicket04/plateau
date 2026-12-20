import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise, type WorkoutSet } from '../../db'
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
  const [menuOpen, setMenuOpen] = useState(false)
  const [noteEditing, setNoteEditing] = useState(false)
  const [todayNoteOpen, setTodayNoteOpen] = useState(false)
  // Bestwerte, die schon angezeigt wurden: Nur ein neu erreichter Bestwert pulsiert kurz,
  // nicht die, die beim Öffnen schon da sind.
  const shownBests = useRef<Set<string> | null>(null)
  const latestBests = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (latestBests.current) shownBests.current = new Set([...(shownBests.current ?? latestBests.current), ...latestBests.current])
  })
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
  latestBests.current = bests
  const freshBests = new Set(shownBests.current ? [...bests].filter((id) => !shownBests.current!.has(id)) : [])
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
      action={
        <span className="header-actions">
          {position.total > 1 && (
            <span className="header-meta" aria-label={`Übung ${position.index} von ${position.total}, wischen zum Wechseln`}>
              {position.index} von {position.total}
            </span>
          )}
          <button className="more-btn" onClick={() => setMenuOpen(true)} aria-label="Weitere Aktionen" aria-expanded={menuOpen}>
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
          </button>
        </span>
      }
    >
      <div className="stack entry-stack">
        <ExerciseNote exercise={exercise} editing={noteEditing} onEdit={() => setNoteEditing(true)} onDone={() => setNoteEditing(false)} />

        {rows.length > 0 ? (
          <CompareTable
            exercise={exercise}
            rows={rows}
            activeId={active?.today?.id}
            bests={bests}
            freshBests={freshBests}
            lastDate={last ? formatDateShort(last.workout.date) : undefined}
            lastNote={last?.note?.trim()}
            onSelect={setSelectedId}
          />
        ) : (
          <p className="muted entry-empty">Noch keine frühere Einheit. Leg los mit dem ersten Satz.</p>
        )}

        {(todayNoteOpen || we.note) && (
          <TodayNote workoutExerciseId={we.id} initial={we.note ?? ''} autoFocus={todayNoteOpen && !we.note} onFocus={() => setTodayNoteOpen(true)} />
        )}

        {next ? (
          <button className="next-link" onClick={() => onOpen(next.id, 'forward')}>
            Weiter: <strong>{next.name}</strong>
            <Chevron />
          </button>
        ) : (
          <button className="next-link" onClick={onBack}>
            Zur Übersicht
            <Chevron />
          </button>
        )}

        {/* Hauptaktion unten im Daumenbereich: bleibt über der Tab-Leiste stehen. */}
        <button className="btn-primary btn-large sticky-bottom entry-add" onClick={add}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Satz hinzufügen
        </button>
      </div>

      {menuOpen && (
        <ActionMenu
          onClose={() => setMenuOpen(false)}
          items={[
            { label: exercise.note ? 'Notiz zur Übung ändern' : 'Notiz zur Übung', icon: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4', onClick: () => setNoteEditing(true) },
            { label: 'Notiz zu heute', icon: 'M6 3.5h9l4 4V20.5H6zM9 12h7M9 16h5', onClick: () => setTodayNoteOpen(true) },
            { label: 'Aus Training entfernen', icon: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3', onClick: remove, danger: true },
          ]}
        />
      )}
    </Screen>
  )
}

/** Veränderung gegenüber dem letzten Mal als kleiner Text („+1 Wdh.“). */
function DeltaText({ delta }: { delta: Delta | null }) {
  if (!delta) return null
  return <span className={`delta ${delta.tone}`}>{delta.text}</span>
}

/** Neuer Bestwert: besser als jeder Satz aus früheren Trainings. */
function BestTag({ fresh }: { fresh: boolean }) {
  // Nur beim ersten Erscheinen pulsieren (der Wert bleibt fest, auch wenn die Zeile neu zeichnet).
  const [pulse] = useState(fresh)
  return <span className={pulse ? 'best-tag pulse' : 'best-tag'}>Bestwert</span>
}

/** Nur Arbeitssätze werden verglichen – bei Aufwärmsätzen wäre das nur Rauschen. */
function rowDelta(ex: Exercise, row: CompareRow): Delta | null {
  return row.today && row.last && !row.isWarmup ? compareSet(ex, row.today, row.last) : null
}

/**
 * Vergleichstabelle: jede Zeile ein Satz, links das letzte Mal, rechts heute.
 * Der gewählte Satz klappt direkt in seiner Zeile auf (große Werte mit Tasten).
 */
function CompareTable({ exercise, rows, activeId, bests, freshBests, lastDate, lastNote, onSelect }: {
  exercise: Exercise
  rows: CompareRow[]
  activeId?: string
  bests: Set<string>
  /** Gerade erst erreichte Bestwerte – deren Schild pulsiert einmal. */
  freshBests: Set<string>
  lastDate?: string
  /** „Notiz zu heute“ aus der Einheit, die die Spalte „Zuletzt“ zeigt. */
  lastNote?: string
  onSelect: (id: string) => void
}) {
  return (
    <section className="card compare" aria-label="Sätze im Vergleich zum letzten Mal">
      <div className="compare-grid compare-head">
        <span>Satz</span>
        <span>{lastDate ? `Zuletzt ${lastDate}` : 'Zuletzt'}</span>
        <span>Heute</span>
      </div>
      {rows.map((row) => {
        const selected = !!row.today && row.today.id === activeId
        const ring = <span className={ringClass(row, selected)}>{row.label}</span>
        const lastText = row.last ? formatSet(exercise, row.last) : '–'
        const lastCell = <span className={row.isWarmup ? 'compare-last warmup' : 'compare-last'}>{lastText}</span>
        if (!row.today) {
          return (
            <div key={row.key} className="compare-grid compare-row open">
              {ring}
              {lastCell}
              <span className="compare-today none">–</span>
            </div>
          )
        }
        const mark = bests.has(row.today.id) ? <BestTag fresh={freshBests.has(row.today.id)} /> : <DeltaText delta={rowDelta(exercise, row)} />
        if (selected) {
          return (
            <div key={row.key} className="compare-active">
              <div className="compare-grid compare-row">
                {ring}
                {lastCell}
                <span className="compare-today">{mark}</span>
              </div>
              <SetEditor key={row.today.id} exercise={exercise} row={row} set={row.today} />
            </div>
          )
        }
        return (
          <button key={row.key} className="compare-grid compare-row" onClick={() => onSelect(row.today!.id)}>
            {ring}
            {lastCell}
            <span className={row.isWarmup ? 'compare-today warmup' : 'compare-today'}>
              {formatSet(exercise, row.today)}
              {mark}
            </span>
          </button>
        )
      })}
      {lastNote && (
        <p className="compare-note">
          <small>Notiz vom {lastDate}</small>
          {lastNote}
        </p>
      )}
    </section>
  )
}

function ringClass(row: CompareRow, selected: boolean): string {
  if (selected) return 'ring active'
  if (!row.today) return 'ring open'
  return row.isWarmup ? 'ring warmup' : 'ring'
}

/** Der gewählte Satz: je Wert ein großes Feld mit Minus/Plus-Tasten, darunter Aufwärmsatz und Löschen. */
function SetEditor({ exercise: ex, row, set: s }: { exercise: Exercise; row: CompareRow; set: WorkoutSet }) {
  const save = (patch: Parameters<typeof updateSet>[1]) => updateSet(s.id, patch)
  const step = (field: SetField) => (dir: 1 | -1) => stepSetValue(s.id, field, stepFor(ex, field, s[field]), dir)

  return (
    <div className="set-editor" role="group" aria-label={row.isWarmup ? 'Aufwärmsatz bearbeiten' : `Satz ${row.label} bearbeiten`}>
      <div className="wells">
        {ex.load === 'weight' && (
          <Well name={ex.perDumbbell ? 'Gewicht pro Hantel' : 'Gewicht'} onStep={step('weightKg')}>
            <NumberField fit decimal name={ex.perDumbbell ? 'Gewicht pro Hantel' : 'Gewicht'} label="kg" value={s.weightKg} onCommit={(v) => save({ weightKg: v })} />
          </Well>
        )}
        {ex.load === 'level' && (
          <Well name="Stufe" onStep={step('level')}>
            <NumberField fit name="Stufe" label="Stufe" value={s.level} onCommit={(v) => save({ level: v })} />
          </Well>
        )}
        {ex.tracksReps && (
          <Well name="Wiederholungen" onStep={step('reps')}>
            <NumberField fit name="Wiederholungen" label="Wdh." value={s.reps} onCommit={(v) => save({ reps: v })} />
          </Well>
        )}
        {ex.tracksTime && (
          <Well name="Zeit" onStep={step('durationSec')}>
            <DurationField fit name="Zeit" label="" value={s.durationSec} onCommit={(v) => save({ durationSec: v })} />
          </Well>
        )}
      </div>
      <div className="editor-foot">
        <button
          type="button"
          className={s.isWarmup ? 'chip-toggle on' : 'chip-toggle'}
          aria-pressed={s.isWarmup}
          onClick={() => save({ isWarmup: !s.isWarmup })}
        >
          Aufwärmsatz
        </button>
        <button type="button" className="quiet-btn" onClick={() => deleteSet(s.id)}>
          Satz löschen
        </button>
      </div>
    </div>
  )
}

/** Ein Wert groß, darunter Minus und Plus als Tasten. */
function Well({ name, onStep, children }: { name: string; onStep: (dir: 1 | -1) => void; children: ReactNode }) {
  return (
    <div className="well">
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

/** Menü hinter „…“: selten gebrauchte Aktionen, damit der Bildschirm ruhig bleibt. */
function ActionMenu({ items, onClose }: {
  items: { label: string; icon: string; onClick: () => void; danger?: boolean }[]
  onClose: () => void
}) {
  // Beim Schließen erst ausblenden (gleichzeitig mit dem Hintergrund), dann entfernen.
  const [closing, setClosing] = useState(false)
  return (
    <>
      <div
        className={closing ? 'menu-backdrop closing' : 'menu-backdrop'}
        onClick={() => setClosing(true)}
        onAnimationEnd={() => closing && onClose()}
      />
      <div className={closing ? 'menu closing' : 'menu'} role="menu">
        {items.map((it) => (
          <button
            key={it.label}
            role="menuitem"
            className={it.danger ? 'menu-item danger' : 'menu-item'}
            disabled={closing}
            onClick={() => {
              setClosing(true)
              it.onClick()
            }}
          >
            {it.label}
            <svg viewBox="0 0 24 24" aria-hidden><path d={it.icon} /></svg>
          </button>
        ))}
      </div>
    </>
  )
}

/** Dauerhafte Notiz der Übung (z. B. Sitzhöhe): nur sichtbar, wenn es eine gibt; antippen zum Bearbeiten. */
function ExerciseNote({ exercise, editing, onEdit, onDone }: { exercise: Exercise; editing: boolean; onEdit: () => void; onDone: () => void }) {
  const [text, setText] = useState(exercise.note)

  if (editing) {
    return (
      <textarea
        className="input"
        rows={2}
        autoFocus
        aria-label="Notiz zur Übung"
        value={text}
        placeholder="Notiz zur Übung, z. B. Sitzhöhe 4, Griff eng"
        onChange={(e) => setText(e.target.value)}
        onBlur={async () => {
          await db.exercises.update(exercise.id, { note: text.trim() })
          onDone()
        }}
      />
    )
  }
  return exercise.note ? (
    <button className="exercise-note" onClick={onEdit}>
      {exercise.note}
    </button>
  ) : null
}

/** Notiz nur für die heutige Einheit. Wird bei jeder Änderung gespeichert. */
function TodayNote({ workoutExerciseId, initial, autoFocus, onFocus }: {
  workoutExerciseId: string
  initial: string
  autoFocus: boolean
  onFocus: () => void
}) {
  const [text, setText] = useState(initial)
  return (
    <label className="field">
      <span>Notiz zu heute</span>
      <textarea
        className="input"
        rows={2}
        autoFocus={autoFocus}
        value={text}
        placeholder="optional"
        onFocus={onFocus}
        onChange={(e) => {
          setText(e.target.value)
          void setWorkoutExerciseNote(workoutExerciseId, e.target.value)
        }}
      />
    </label>
  )
}
