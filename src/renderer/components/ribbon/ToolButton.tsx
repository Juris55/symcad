import { CommandGlyph, type CommandIconName, type IconRole } from '../../icons/registry'
import { useAppStore } from '../../store/useAppStore'
import type { LucideIcon } from 'lucide-react'

export interface ToolButtonProps {
  icon: LucideIcon
  iconName?: CommandIconName
  role?: IconRole
  label: string
  disabled?: boolean
  active?: boolean
  onClick?: () => void
  compact?: boolean
  title?: string
}

export default function ToolButton({ icon: Icon, iconName, role = 'solid', label, disabled = false, active = false, onClick, compact = false, title }: ToolButtonProps) {
  const iconsEnabled = useAppStore((state) => state.iconsEnabled)
  const iconLabelMode = useAppStore((state) => state.iconLabelMode)
  const iconSize = useAppStore((state) => state.iconSize)
  const ribbonLabels = useAppStore((state) => state.ribbonShowLabels)
  // The ribbon is icon-first: names appear in the tooltip unless the user turns
  // labels on. That keeps every command visible in a single, short row.
  const showIcon = iconsEnabled && iconLabelMode !== 'labels'
  const showLabel = !iconsEnabled || iconLabelMode === 'labels' || (ribbonLabels && iconLabelMode === 'both')
  const size = showLabel
    ? (compact ? Math.max(12, iconSize - 3) : iconSize)
    : Math.max(19, iconSize)
  return (
    <button
      type="button"
      className={`tool-button${active ? ' active' : ''}${compact ? ' tool-compact' : ''}${showLabel ? '' : ' icon-only'}`}
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
    >
      {showIcon && (iconName ? <CommandGlyph name={iconName} fallback={Icon} role={role} size={size} /> : <Icon size={size} strokeWidth={1.7} />)}
      {showLabel && <span>{label}</span>}
    </button>
  )
}
