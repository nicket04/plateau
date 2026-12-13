import { useEffect, useRef, useState } from 'react'
import { durationFromInput, formatDuration, parseDecimal, parseInteger } from '../logic'

interface Props {
  label: string
  value: number | undefined
  onCommit: (value: number | undefined) => void
  /** Name fürs Vorlesen, wenn label nur eine Einheit ist (z. B. „Gewicht“ bei „kg“). */
  name?: string
  /** Feld so breit wie der Wert, Einheit direkt dahinter. */
  fit?: boolean
}

/** Breite für fit: so viele Zeichen wie der Text (oder der Platzhalter) hat. */
const fitWidth = (text: string, placeholder: string) => ({ width: `calc(${Math.max(text.length || placeholder.length, 1)}ch + 4px)` })

/** Wert → Text fürs Eingabefeld (ohne Tausenderpunkt, mit Komma). */
const toText = (n: number | undefined) => (n == null ? '' : String(n).replace('.', ','))

/**
 * Zahlenfeld mit eigener Text-Zwischenablage, damit Eingaben wie "22," möglich sind.
 * Gültige Werte werden sofort gespeichert (onCommit), ungültige ignoriert.
 */
export function NumberField({ label, value, onCommit, name, fit, decimal = false }: Props & { decimal?: boolean }) {
  const [text, setText] = useState(toText(value))
  const focused = useRef(false)

  // Änderungen von außen übernehmen, aber nicht während man tippt.
  useEffect(() => {
    if (!focused.current) setText(toText(value))
  }, [value])

  return (
    <label className={fit ? 'num-field fit' : 'num-field'}>
      <input
        className="input num"
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        aria-label={name}
        style={fit ? fitWidth(text, '–') : undefined}
        value={text}
        placeholder="–"
        onFocus={(e) => {
          focused.current = true
          e.target.select()
        }}
        onBlur={() => {
          focused.current = false
          setText(toText(value))
        }}
        onChange={(e) => {
          setText(e.target.value)
          const n = decimal ? parseDecimal(e.target.value) : parseInteger(e.target.value)
          if (n !== null) onCommit(n)
        }}
      />
      <span>{label}</span>
    </label>
  )
}

/** Zeitfeld: Ziffern tippen, "130" wird zu 1:30. */
export function DurationField({ label, value, onCommit, name, fit }: Props) {
  const toTime = (s: number | undefined) => (s == null ? '' : formatDuration(s))
  const [text, setText] = useState(toTime(value))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(toTime(value))
  }, [value])

  return (
    <label className={fit ? 'num-field fit' : 'num-field'}>
      <input
        className="input num"
        type="text"
        inputMode="numeric"
        aria-label={name}
        style={fit ? fitWidth(text, 'm:ss') : undefined}
        value={text}
        placeholder="m:ss"
        onFocus={() => (focused.current = true)}
        onBlur={() => (focused.current = false)}
        onChange={(e) => {
          const sec = durationFromInput(e.target.value)
          setText(toTime(sec))
          onCommit(sec)
        }}
      />
      <span>{label}</span>
    </label>
  )
}
