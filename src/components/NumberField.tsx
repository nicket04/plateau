import { useEffect, useRef, useState } from 'react'
import { durationFromInput, formatDuration, parseDecimal, parseInteger } from '../logic'

interface Props {
  label: string
  value: number | undefined
  onCommit: (value: number | undefined) => void
}

/** Wert → Text fürs Eingabefeld (ohne Tausenderpunkt, mit Komma). */
const toText = (n: number | undefined) => (n == null ? '' : String(n).replace('.', ','))

/**
 * Zahlenfeld mit eigener Text-Zwischenablage, damit Eingaben wie "22," möglich sind.
 * Gültige Werte werden sofort gespeichert (onCommit), ungültige ignoriert.
 */
export function NumberField({ label, value, onCommit, decimal = false }: Props & { decimal?: boolean }) {
  const [text, setText] = useState(toText(value))
  const focused = useRef(false)

  // Änderungen von außen übernehmen, aber nicht während man tippt.
  useEffect(() => {
    if (!focused.current) setText(toText(value))
  }, [value])

  return (
    <label className="num-field">
      <input
        className="input num"
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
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
export function DurationField({ label, value, onCommit }: Props) {
  const toTime = (s: number | undefined) => (s == null ? '' : formatDuration(s))
  const [text, setText] = useState(toTime(value))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(toTime(value))
  }, [value])

  return (
    <label className="num-field">
      <input
        className="input num"
        type="text"
        inputMode="numeric"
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
