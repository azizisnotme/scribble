import { useState } from 'react'
import {
  LayoutGrid,
  PencilLine,
  FileText,
  ScanText,
  BarChart3,
  Settings,
  Sparkles,
  UserRound,
  Keyboard,
  ChevronsUpDown,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'

import { ScribbleMarkBadge } from '@/components/ScribbleMark'
import { useTypingRunning } from '@/lib/typing-session'

export type NavId =
  | 'dashboard'
  | 'live'
  | 'scribbles'
  | 'templates'
  | 'ocr'
  | 'analytics'
  | 'scribble-ai'
  | 'write'
  | 'ai-core'
  | 'account'
  | 'admin'
  | 'settings'

interface NavItem {
  id: NavId
  label: string
  Icon: typeof LayoutGrid
}

export const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutGrid },
  { id: 'live', label: 'Live typing', Icon: Keyboard },
  { id: 'scribbles', label: 'My Scribbles', Icon: PencilLine },
  { id: 'templates', label: 'Templates', Icon: FileText },
  { id: 'ocr', label: 'Extract Text', Icon: ScanText },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'scribble-ai', label: 'Scribble AI', Icon: Sparkles },
  { id: 'account', label: 'Account', Icon: UserRound },
  { id: 'admin', label: 'Admin', Icon: ShieldCheck },
]

const GROUPS: { label: string; ids: NavId[] }[] = [
  { label: 'Workspace', ids: ['dashboard', 'live', 'scribble-ai'] },
  { label: 'Library', ids: ['scribbles', 'templates', 'ocr'] },
  { label: 'Insights', ids: ['analytics', 'admin'] },
]

interface SidebarProps {
  displayName?: string
  active: NavId
  onChange: (id: NavId) => void
  isAdmin: boolean
  hidden?: NavId[]
}

export function Sidebar({ displayName, active, onChange, isAdmin, hidden = [] }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('scribble_sidebar_collapsed') === '1')

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      localStorage.setItem('scribble_sidebar_collapsed', value ? '0' : '1')
      return !value
    })
  }

  const running = useTypingRunning()
  const name = typeof displayName === 'string' ? displayName.trim() : ''
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

  const itemsById = new Map(NAV.map((item) => [item.id, item]))

  return (
    <aside aria-label="Workspace" data-compact={collapsed} className="rail flex h-full shrink-0 flex-col border-r border-border bg-sidebar">
      <div className="rail-brand">
        <ScribbleMarkBadge />
        <span className="rail-text text-[23px] font-bold tracking-[-.05em]">Scribble</span>
      </div>
      <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {GROUPS.map((group) => {
          const items = group.ids
            .map((id) => itemsById.get(id))
            .filter((item): item is NavItem => {
              if (!item) return false
              return (item.id !== 'admin' || isAdmin) && !hidden.includes(item.id)
            })
          if (items.length === 0) return null
          return (
            <div key={group.label}>
              <p className="rail-text">{group.label}</p>
              {items.map(({ id, label, Icon }) => {
                const isActive = id === active
                return (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={label}
                    onClick={() => onChange(id)}
                    className="rail-item"
                  >
                    <Icon className="size-[18px] shrink-0" strokeWidth={1.8} />
                    <span className="rail-text truncate">{label}</span>
                    {id === 'live' && running && <span aria-label="Running" className="absolute right-1 top-1 size-2 rounded-full bg-emerald-400"/>}
                  </button>
                )
              })}
            </div>
          )
        })}
      </nav>

      <div className="rail-bottom">
        <div className="flex items-center">
          <button title="Settings" aria-label="Settings" aria-current={active === 'settings' ? 'page' : undefined} onClick={() => onChange('settings')} className="rail-item flex-1">
            <Settings className="size-[18px]" /><span className="rail-text">Settings</span>
          </button>
          <button onClick={toggleCollapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="rail-toggle rounded-lg p-2 text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground">
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
        {!hidden.includes('account') && <button title="Account" aria-label="Account" aria-current={active === 'account' ? 'page' : undefined} onClick={() => onChange('account')} className="rail-item rail-account">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">{initials || <UserRound className="size-4"/>}</span>
          <span className="rail-text min-w-0 flex-1 text-left">
            <span className="block truncate font-semibold text-sidebar-foreground">{name || 'My account'}</span>
            <span className="block text-[11px] font-normal text-sidebar-muted">{isAdmin ? 'Admin' : 'Account'}</span>
          </span>
          <ChevronsUpDown className="rail-text size-4 shrink-0" />
        </button>}
      </div>
    </aside>
  )
}
