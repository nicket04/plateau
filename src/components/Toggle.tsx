interface Props {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** iOS-artiger Schalter; die ganze Zeile ist antippbar. */
export function Toggle({ label, hint, checked, onChange }: Props) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        {label}
        {hint && <small className="muted">{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}
