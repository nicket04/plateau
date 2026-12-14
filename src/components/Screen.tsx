import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Zurück-Pfeil links (z. B. aus einer Detailseite). */
  onBack?: () => void
  backLabel?: string
  /** Aktion rechts im Kopf, z. B. ein "+"-Button. */
  action?: ReactNode
  /** Kleine Zeile über dem Titel, z. B. das Datum. */
  eyebrow?: string
  children: ReactNode
}

/**
 * Rahmen für jeden Bildschirm: Kopfzeile + Inhalt (Safe Areas sind im CSS berücksichtigt).
 * Die Zeile mit dem Zurück-Pfeil gibt es nur auf Unterseiten; auf Hauptseiten sitzt der Titel
 * direkt oben und eine Aktion (z. B. „+“) steht rechts neben ihm.
 */
export function Screen({ title, onBack, backLabel = 'Zurück', action, eyebrow, children }: Props) {
  return (
    <>
      <header className="app-header">
        {onBack && (
          <div className="header-bar">
            <button className="header-btn back" onClick={onBack}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
              {backLabel}
            </button>
            {action}
          </div>
        )}
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {!onBack && action ? (
          <div className="title-row">
            <h1>{title}</h1>
            {action}
          </div>
        ) : (
          <h1>{title}</h1>
        )}
      </header>
      <main className="app-main">{children}</main>
    </>
  )
}
