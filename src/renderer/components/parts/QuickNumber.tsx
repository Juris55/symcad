import { useEffect, useState } from 'react'

/** Number input with -/+ step buttons, comma decimals and an optional max clamp. */
export default function QuickNumber({ label, value, unit, step, min, max, className, dataParam, onChange }: {
  label: string
  value: number
  unit?: string
  step: number
  min: number
  max?: number
  className?: string
  dataParam?: string
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(4))))
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setDraft(String(Number(value.toFixed(4)))) }, [value, editing])
  const clampValue = (next: number) => (max === undefined ? Math.max(min, next) : Math.min(max, Math.max(min, next)))
  const commit = (raw: string) => {
    const parsed = Number(raw.replace(',', '.'))
    if (!raw.trim() || !Number.isFinite(parsed)) { setDraft(String(Number(value.toFixed(4)))); return }
    const next = clampValue(parsed)
    setDraft(String(Number(next.toFixed(4))))
    onChange(next)
  }
  const bump = (delta: number) => {
    const next = clampValue(Number((Number(draft.replace(',', '.')) || value) + delta))
    setDraft(String(Number(next.toFixed(4))))
    onChange(next)
  }
  return (
    <label className={`pb-field${className ? ` ${className}` : ''}`}>
      <span>{label}</span>
      <span className="pb-field-input">
        <button type="button" className="pb-step" aria-label={`${label} -`} onClick={() => bump(-step)}>−</button>
        <input
          type="text"
          inputMode="decimal"
          aria-label={label}
          data-param={dataParam}
          value={draft}
          onFocus={(event) => { setEditing(true); event.currentTarget.select() }}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={(event) => { setEditing(false); commit(event.currentTarget.value) }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { commit(event.currentTarget.value); event.currentTarget.blur() }
            else if (event.key === 'ArrowUp') { event.preventDefault(); bump(event.shiftKey ? step * 10 : step) }
            else if (event.key === 'ArrowDown') { event.preventDefault(); bump(event.shiftKey ? -step * 10 : -step) }
          }}
        />
        <button type="button" className="pb-step" aria-label={`${label} +`} onClick={() => bump(step)}>+</button>
        {unit ? <small>{unit}</small> : null}
      </span>
    </label>
  )
}
