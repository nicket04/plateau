import type { ReactNode } from 'react'

export type Tab = 'training' | 'history' | 'exercises' | 'more'

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  {
    id: 'training',
    label: 'Training',
    icon: (
      <svg viewBox="0 0 24 24"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" /></svg>
    ),
  },
  {
    id: 'history',
    label: 'Verlauf',
    icon: (
      <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>
    ),
  },
  {
    id: 'exercises',
    label: 'Übungen',
    icon: (
      <svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
    ),
  },
  {
    id: 'more',
    label: 'Mehr',
    icon: (
      <svg viewBox="0 0 24 24" className="filled"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
    ),
  },
]

export function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tab-bar">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={t.id === active ? 'tab active' : 'tab'}
          onClick={() => onChange(t.id)}
          aria-current={t.id === active ? 'page' : undefined}
        >
          <span className="tab-icon" aria-hidden>{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
