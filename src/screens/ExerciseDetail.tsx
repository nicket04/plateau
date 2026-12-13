import { Fragment, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type ChartMetric } from '../db'
import { availableMetrics, defaultChartMetric, measureSummary, METRIC_LABELS } from '../exercise'
import { bestPoint, buildChartPoints, formatMetricValue, RANGE_LABELS, type Range } from '../chart'
import { formatDateWeekday, formatSet } from '../logic'
import { getExerciseSessions } from '../workoutStore'
import { Screen } from '../components/Screen'
import { Segmented } from '../components/Segmented'
import { Toggle } from '../components/Toggle'
import { ProgressChart } from '../components/ProgressChart'

interface Props {
  exerciseId: string
  onBack: () => void
  onEdit: () => void
}

/** Detailseite einer Übung: Notiz, Verlaufsgraph, alle bisherigen Einheiten. */
export function ExerciseDetail({ exerciseId, onBack, onEdit }: Props) {
  const data = useLiveQuery(async () => {
    const exercise = await db.exercises.get(exerciseId)
    if (!exercise) return null
    return { exercise, sessions: await getExerciseSessions(exerciseId) }
  }, [exerciseId])
  const [range, setRange] = useState<Range>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Übung" onBack={onBack} backLabel="Übungen">
        <p className="empty muted">Diese Übung gibt es nicht mehr.</p>
      </Screen>
    )
  }

  const { exercise, sessions } = data
  const metrics = availableMetrics(exercise)
  const metric: ChartMetric = metrics.includes(exercise.chartMetric) ? exercise.chartMetric : defaultChartMetric(exercise)
  const points = buildChartPoints(sessions, metric, range)
  const best = bestPoint(buildChartPoints(sessions, metric, 'all'))
  const selected = points.find((p) => p.session.workout.id === selectedId) ?? points[points.length - 1]

  // Einheiten mit Sätzen, neueste zuerst
  const history = sessions
    .filter((s) => s.sets.length > 0)
    .sort((a, b) =>
      a.workout.date === b.workout.date ? b.workout.createdAt - a.workout.createdAt : a.workout.date < b.workout.date ? 1 : -1,
    )

  const valueText = (v: number) => formatMetricValue(metric, v, exercise.perDumbbell)

  return (
    <Screen
      title={exercise.name}
      onBack={onBack}
      backLabel="Übungen"
      action={<button className="header-btn" onClick={onEdit}>Bearbeiten</button>}
    >
      <div className="stack">
        <p className="muted subtitle">
          {exercise.category} · {measureSummary(exercise)}
          {exercise.archived && ' · archiviert'}
        </p>
        {exercise.note && <p className="exercise-note static">{exercise.note}</p>}

        <section className="card form">
          <Toggle
            label="Graph anzeigen"
            checked={exercise.showChart}
            onChange={(v) => db.exercises.update(exercise.id, { showChart: v })}
          />
          {exercise.showChart && (
            <>
              {metrics.length > 1 && (
                <Segmented<ChartMetric>
                  ariaLabel="Metrik"
                  value={metric}
                  onChange={(m) => db.exercises.update(exercise.id, { chartMetric: m })}
                  options={metrics.map((m) => ({ value: m, label: METRIC_LABELS[m] }))}
                />
              )}
              <Segmented<Range>
                ariaLabel="Zeitraum"
                value={range}
                onChange={setRange}
                options={(Object.keys(RANGE_LABELS) as Range[]).map((r) => ({ value: r, label: RANGE_LABELS[r] }))}
              />
              {points.length === 0 ? (
                <p className="muted center chart-empty">
                  {history.length === 0 ? 'Noch keine Einheiten.' : 'Keine Einheiten in diesem Zeitraum.'}
                </p>
              ) : (
                <ProgressChart
                  points={points}
                  metric={metric}
                  selectedId={selected?.session.workout.id}
                  onSelect={(p) => setSelectedId(p.session.workout.id)}
                />
              )}
              {selected && (
                <div className="chart-selection">
                  <div className="row">
                    <strong>{formatDateWeekday(selected.session.workout.date)}</strong>
                    <strong>{valueText(selected.value)}</strong>
                  </div>
                  <p>
                    {selected.session.sets
                      .filter((s) => !s.isWarmup)
                      .map((s) => formatSet(exercise, s))
                      .join(', ')}
                  </p>
                </div>
              )}
              {best && (
                <p className="muted best">
                  Bestwert: {valueText(best.value)} am {formatDateWeekday(best.session.workout.date)}
                </p>
              )}
            </>
          )}
        </section>

        <section className="list-group">
          <h2>Einheiten ({history.length})</h2>
          {history.length === 0 ? (
            <p className="muted">Diese Übung wurde noch nicht trainiert.</p>
          ) : (
            <ul className="list session-list">
              {history.map((s) => (
                <li key={s.workoutExerciseId}>
                  <span className="session-date">{formatDateWeekday(s.workout.date)}</span>
                  <span>
                    {s.sets.map((set, i) => (
                      <Fragment key={set.id}>
                        <span className={set.isWarmup ? 'warmup nowrap-set' : 'nowrap-set'}>
                          {set.isWarmup && <b className="w-tag">W</b>}
                          {formatSet(exercise, set)}
                          {i < s.sets.length - 1 && ','}
                        </span>
                        {i < s.sets.length - 1 && ' '}
                      </Fragment>
                    ))}
                  </span>
                  {s.note && <small className="muted session-note">{s.note}</small>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Screen>
  )
}
