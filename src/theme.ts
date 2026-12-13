import { useSyncExternalStore } from 'react'

// Erscheinungsbild: System (folgt dem iPhone), Hell oder Dunkel.
// Gespeichert in localStorage (nicht in der Datenbank), damit es schon vor dem
// ersten Zeichnen bekannt ist – siehe das kleine Skript in index.html.

export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

const KEY = 'plateau-theme'
const EVENT = 'plateau-theme-change'
/** Hintergrundfarben je Modus – für die Statusleiste (theme-color). */
export const THEME_BG: Record<Theme, string> = { light: '#D8CFBC', dark: '#1F1E1D' }

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function resolveTheme(pref: ThemePref = getThemePref()): Theme {
  if (pref === 'system') return darkQuery().matches ? 'dark' : 'light'
  return pref
}

function applyTheme() {
  const theme = resolveTheme()
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[theme])
  window.dispatchEvent(new Event(EVENT))
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    /* privater Modus o. Ä.: dann gilt die Wahl nur bis zum Neuladen */
  }
  applyTheme()
}

/** Beim Start aufrufen: Modus setzen und auf Systemwechsel reagieren. */
export function initTheme() {
  applyTheme()
  darkQuery().addEventListener('change', () => {
    if (getThemePref() === 'system') applyTheme()
  })
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  return () => window.removeEventListener(EVENT, cb)
}

/** Aktueller Modus ('light' | 'dark'), aktualisiert sich bei jedem Wechsel. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
}

/** Gewählte Einstellung (System/Hell/Dunkel), aktualisiert sich bei jedem Wechsel. */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, getThemePref)
}

/** Liest eine Farbe aus den CSS-Variablen, z. B. cssColor('--c-accent-line'). */
export function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
