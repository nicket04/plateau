import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { measureSummary } from '../../exercise'
import { Screen } from '../../components/Screen'

interface Props {
  templateId: string
  onBack: () => void
  onEdit: () => void
  onStart: () => void
}

/** Seite einer Vorlage: Übungen in Reihenfolge, Training starten, oben rechts „Bearbeiten“. */
export function TemplateDetail({ templateId, onBack, onEdit, onStart }: Props) {
  const data = useLiveQuery(async () => {
    const template = await db.templates.get(templateId)
    if (!template) return null
    const exercises = await db.exercises.bulkGet(template.exerciseIds)
    return { template, exercises: exercises.filter((e) => e !== undefined) }
  }, [templateId])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Screen title="Vorlage" onBack={onBack} backLabel="Training">
        <p className="empty muted">Diese Vorlage gibt es nicht mehr.</p>
      </Screen>
    )
  }

  const { template, exercises } = data
  return (
    <Screen
      title={template.name}
      onBack={onBack}
      backLabel="Training"
      action={<button className="header-btn" onClick={onEdit}>Bearbeiten</button>}
    >
      <div className="stack">
        <p className="muted subtitle">
          {exercises.length} {exercises.length === 1 ? 'Übung' : 'Übungen'}
        </p>
        <ol className="list template-exercises">
          {exercises.map((e, i) => (
            <li key={e.id} className="list-item static">
              <span className="ring">{i + 1}</span>
              <span className="list-item-main">
                <span>{e.name}</span>
                <small className="muted">
                  {e.category} · {measureSummary(e)}
                  {e.archived && ' · archiviert'}
                </small>
              </span>
            </li>
          ))}
        </ol>
        <button className="btn-primary btn-large" onClick={onStart}>
          Training starten
        </button>
      </div>
    </Screen>
  )
}
