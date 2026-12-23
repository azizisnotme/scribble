import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'

interface ControlPanelProps {
  label: string
  value?: string
  description?: string
  icon: LucideIcon
  position: 'target' | 'speed' | 'delay' | 'options' | 'draft'
  children: ReactNode
  inactive?: boolean
  attention?: boolean
}

/** Keep the contents mounted so changing panels never resets a document selection. */
export function ControlPanel({ label, value, description, icon: Icon, position, children, inactive, attention }: ControlPanelProps) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  if (inactive && expanded) setExpanded(false)
  const open = expanded && !inactive
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setExpanded(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setExpanded(false)
      trigger.current?.focus()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('focusin', outside)
    window.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('focusin', outside)
      window.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return <div ref={root} className={'control control-' + position} data-attention={attention || undefined}>
    <button type="button" ref={trigger} className="control-button" title={value ? label + ' · ' + (description || value) : label}
      aria-label={value ? label + ', ' + value : label} aria-controls={id} aria-expanded={open}
      disabled={inactive} onClick={() => setExpanded(!open)}>
      <Icon className="control-symbol" />
      {value && <>
        <span className="min-w-0 flex-1 text-left">
          <span className="control-label">{label}</span>
          <span className="control-value">{value}</span>
        </span>
        <ChevronDown className="control-arrow" />
      </>}
    </button>
    <div id={id} className="control-panel" role="group" aria-label={label} hidden={!open} onClick={event => {
      if (event.target instanceof Element && event.target.closest('[data-close-panel]')) {
        setExpanded(false)
        trigger.current?.focus()
      }
    }}>
      {children}
    </div>
  </div>
}
