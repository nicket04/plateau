import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Zurück-Pfeil links (z. B. aus einer Detailseite). */
  onBack?: () => void
  backLabel?: string
  /** Aktion rechts im Kopf, z. B. ein "+"-Button. */
  action?: ReactNode
  children: ReactNode
}

/** Rahmen für jeden Bildschirm: Kopfzeile + Inhalt (Safe Areas sind im CSS berücksichtigt). */
export function Screen({ title, onBack, backLabel = 'Zurück', action, children }: Props) {
  return (
    <>
      <header className="app-header">
        <div className="header-bar">
          {onBack ? (
            <button className="header-btn back" onClick={onBack}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
              {backLabel}
            </button>
          ) : <span />}
          {action}
        </div>
        <h1>{title}</h1>
      </header>
      <main className="app-main">{children}</main>
    </>
  )
}
