import { useEffect, useState } from 'react'
import { Keyboard } from 'lucide-react'

import { cn } from '@/lib/utils'

import { useAppPolicy } from '@/lib/app-policy'
import { useControls } from '@/lib/preferences'

const SHORTCUTS = [
  { keys: 'F9', action: 'Start typing', note: 'Uses your Live destination' },
  { keys: 'F10', action: 'Stop', note: 'Cancels immediately' },
  { keys: 'F11', action: 'Pause / resume', note: 'Hold position in text' },
] as const

export function LiveShortcutsMenu({ className }: { className?: string }) {
  const { keys } = useControls()
  const { hotkeysOn } = useAppPolicy()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="Keyboard shortcuts" aria-label="Keyboard shortcuts" className="head-tool shortcut-button"
      >
        <Keyboard className="size-[19px]" strokeWidth={1.85} />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close shortcuts menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(320px,calc(100vw-3rem))] rounded-xl border border-border/60 bg-card p-3 shadow-xl">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Live typing keys
            </p>
            {hotkeysOn ? <ul className="space-y-2">
              {SHORTCUTS.map((s, index) => (
                <li key={s.keys} className="flex items-start justify-between gap-3 text-[12px]">
                  <div>
                    <p className="font-medium text-foreground">{s.action}</p>
                    <p className="text-[11px] text-muted-foreground">{s.note}</p>
                  </div>
                  <kbd className="shrink-0 rounded-md border border-border/70 bg-secondary/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                    F{keys[index]}
                  </kbd>
                </li>
              ))}
            </ul> : <p className="text-sm">Global shortcuts are turned off for this workspace.</p>}
            <p className="mt-3 border-t border-border/50 pt-2 text-[11px] leading-relaxed text-muted-foreground">
              Ctrl K opens search. Stop and pause work across screens when global shortcuts are enabled.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
