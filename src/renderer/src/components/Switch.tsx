import type { ReactNode } from 'react'

export function Switch({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  )
}

export function SwitchRow({
  title,
  description,
  icon,
  checked,
  onChange,
  disabled = false
}: {
  title: string
  description?: string
  icon?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}): JSX.Element {
  return (
    <div className="switch-row" data-disabled={disabled}>
      <div className="switch-copy">
        <div className="switch-title">
          {icon}
          {title}
        </div>
        {description ? <div className="switch-desc">{description}</div> : null}
      </div>
      <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  )
}
