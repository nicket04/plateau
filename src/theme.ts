import { useSyncExternalStore } from 'react'

// Erscheinungsbild: Modus (System/Hell/Dunkel) und Farbschema (Paper & Asphalt / Blau & Rot).
// Gespeichert in localStorage (nicht in der Datenbank), damit es schon vor dem
// ersten Zeichnen bekannt ist – siehe das kleine Skript in index.html.

export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'
/** asphalt: Paper & Asphalt, nur zwei Farben (Standard) · blaurot: Zeitungspapier, Blau, Rot */
export type Scheme = 'blaurot' | 'asphalt'

const KEY = 'plateau-theme'
const SCHEME_KEY = 'plateau-scheme'
const EVENT = 'plateau-theme-change'
/** Hintergrundfarben je Schema und Modus – für die Statusleiste (theme-color). */
export const THEME_BG: Record<Scheme, Record<Theme, string>> = {
  blaurot: { light: '#ECE5DC', dark: '#0B1928' },
  asphalt: { light: '#EFEDE3', dark: '#302F2C' },
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function getScheme(): Scheme {
  try {
    // Nur „Blau & Rot“ wird gespeichert; alles andere (auch kein Eintrag) ist der Standard „Paper & Asphalt“.
    return localStorage.getItem(SCHEME_KEY) === 'blaurot' ? 'blaurot' : 'asphalt'
  } catch {
    return 'asphalt'
  }
}

export function resolveTheme(pref: ThemePref = getThemePref()): Theme {
  if (pref === 'system') return darkQuery().matches ? 'dark' : 'light'
  return pref
}

function applyTheme() {
  const theme = resolveTheme()
  const scheme = getScheme()
  const root = document.documentElement
  root.dataset.theme = theme
  if (scheme === 'blaurot') delete root.dataset.scheme
  else root.dataset.scheme = scheme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[scheme][theme])
  window.dispatchEvent(new Event(EVENT))
}

export function setScheme(scheme: Scheme) {
  try {
    if (scheme === 'asphalt') localStorage.removeItem(SCHEME_KEY)
    else localStorage.setItem(SCHEME_KEY, scheme)
  } catch {
    /* privater Modus o. Ä.: dann gilt die Wahl nur bis zum Neuladen */
  }
  applyTheme()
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

/** Gewähltes Farbschema, aktualisiert sich bei jedem Wechsel. */
export function useScheme(): Scheme {
  return useSyncExternalStore(subscribe, getScheme)
}

/** Gewählte Einstellung (System/Hell/Dunkel), aktualisiert sich bei jedem Wechsel. */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, getThemePref)
}

/** Liest eine Farbe aus den CSS-Variablen, z. B. cssColor('--c-accent-line'). */
export function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
