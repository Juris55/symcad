import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function SettingsRow({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <div className="su-row">
      <div className="su-row-text">
        <strong>{label}</strong>
        {help ? <small>{help}</small> : null}
      </div>
      <div className="su-row-control">{children}</div>
    </div>
  )
}

export function SettingsCard({ title, icon, children, wide = false }: { title: string; icon?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`su-card${wide ? ' su-card-wide' : ''}`}>
      <header>{icon ? <span className="su-card-icon">{icon}</span> : null}<h3>{title}</h3></header>
      <div className="su-card-body">{children}</div>
    </section>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`su-switch${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="su-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          data-value={option.value}
          aria-pressed={option.value === value}
          className={option.value === value ? 'on' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Select({ value, options, onChange, label }: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; label: string }) {
  return (
    <select className="su-select" aria-label={label} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
}

export function NumberField({ value, min, max, step = 1, suffix, onChange, label }: { value: number; min: number; max: number; step?: number; suffix?: string; onChange: (value: number) => void; label: string }) {
  const [draft, setDraft] = useState(String(value))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setDraft(String(value))
  }, [value, focused])

  const commit = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed === '-' || trimmed === '.') {
      setDraft(String(value))
      return
    }
    const next = Number(trimmed)
    if (Number.isFinite(next)) {
      const clamped = Math.min(max, Math.max(min, next))
      onChange(clamped)
      setDraft(String(clamped))
    } else {
      setDraft(String(value))
    }
  }

  return (
    <span className="su-number">
      <input
        aria-label={label}
        type="number"
        value={focused ? draft : String(value)}
        min={min}
        max={max}
        step={step}
        onFocus={() => {
          setFocused(true)
          setDraft(String(value))
        }}
        onChange={(event) => {
          const raw = event.currentTarget.value
          setDraft(raw)
          if (raw.trim() === '' || raw.trim() === '-' || raw.trim() === '.') return
          const next = Number(raw)
          if (Number.isFinite(next) && next >= min && next <= max) onChange(next)
        }}
        onBlur={(event) => {
          setFocused(false)
          commit(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit(event.currentTarget.value)
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            setDraft(String(value))
            event.currentTarget.blur()
          }
        }}
      />
      {suffix ? <small>{suffix}</small> : null}
    </span>
  )
}

export function Slider({ value, min, max, step = 0.05, onChange, label, format }: { value: number; min: number; max: number; step?: number; onChange: (value: number) => void; label: string; format?: (value: number) => string }) {
  return (
    <span className="su-slider">
      <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} />
      <small>{format ? format(value) : value}</small>
    </span>
  )
}

export function TextField({ value, onChange, label, placeholder, type = 'text', monospace = false, testId }: { value: string; onChange: (value: string) => void; label: string; placeholder?: string; type?: 'text' | 'password'; monospace?: boolean; testId?: string }) {
  return (
    <input
      className={`su-text${monospace ? ' su-mono' : ''}`}
      data-testid={testId}
      aria-label={label}
      type={type}
      value={value}
      placeholder={placeholder}
      spellCheck={false}
      autoComplete="off"
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}

export function ActionButton({ children, onClick, tone = 'normal', title, disabled = false, dataCommand, dataAction, ...rest }: {
  children: ReactNode
  onClick: () => void
  tone?: 'normal' | 'accent' | 'danger'
  title?: string
  disabled?: boolean
  dataCommand?: string
  dataAction?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onClick' | 'title' | 'disabled'>) {
  return <button type="button" {...rest} data-command={dataCommand} data-action={dataAction} title={title} className={`su-button su-${tone}`} onClick={onClick} disabled={disabled}>{children}</button>
}

export function ColorField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="su-color" title={label}>
      <input aria-label={label} type="color" value={value} onChange={(event) => onChange(event.currentTarget.value)} />
      <span style={{ background: value }} />
      <code>{value.toUpperCase()}</code>
    </label>
  )
}
