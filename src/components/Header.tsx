import { PenLine } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { NavId } from '@/components/Sidebar'

interface HeaderProps {
  title: string
  onNavigate: (id: NavId) => void
}

export function Header({ title, onNavigate }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/30 px-6">
      <div className="min-w-0">
        <h1 className="min-w-0 truncate text-[18px] font-semibold leading-none tracking-tight text-foreground">
          {title}
        </h1>
      </div>

      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 gap-1.5 rounded-lg px-3 text-xs font-medium"
        onClick={() => onNavigate('scribbles')}
      >
        <PenLine className="h-4 w-4" strokeWidth={2.2} />
        My scribbles
      </Button>
    </header>
  )
}
