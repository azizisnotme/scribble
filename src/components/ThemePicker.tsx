import { useRef, useState } from 'react'
import { Palette, X } from 'lucide-react'
import { getUiTheme, setUiTheme, type UiThemeId } from '@/lib/theme'
import { useAppPolicy } from '@/lib/app-policy'
import { AccentPicker } from './Preferences'

const THEMES: { id: UiThemeId; label: string; note: string; swatch: string; paper: string; sidebar: string }[] = [
  { id: 'studio', label: 'Studio', note: 'Charcoal and apricot', swatch: '#FFA575', paper: '#141517', sidebar: '#101113' },
  { id: 'cobalt', label: 'Cobalt', note: 'Midnight ink', swatch: '#4F7CFF', paper: '#0B1220', sidebar: '#070B14' },
  { id: 'bloodlust', label: 'Bloodlust', note: 'Warm red night', swatch: '#F0435A', paper: '#14080B', sidebar: '#0C0507' },
  { id: 'toxic', label: 'Toxic', note: 'Ink green', swatch: '#22C55E', paper: '#07140F', sidebar: '#04110C' },
  { id: 'hearth', label: 'Hearth', note: 'Amber fire', swatch: '#F5A524', paper: '#1A1008', sidebar: '#100A05' },
  { id: 'tide', label: 'Tide', note: 'Deep sea', swatch: '#22C3D6', paper: '#06141A', sidebar: '#041016' },
  { id: 'noir', label: 'Noir', note: 'Silver on black', swatch: '#E8E8E8', paper: '#101010', sidebar: '#0A0A0A' },
  { id: 'sketch', label: 'Sketch', note: 'Graphite, sharp edges', swatch: '#C5CED6', paper: '#12161C', sidebar: '#0E1116' },
  { id: 'classic_light', label: 'Classic Light', note: 'Warm paper desk', swatch: '#2F62C4', paper: '#FBF7F0', sidebar: '#EFE6D8' },
  { id: 'frost', label: 'Frost', note: 'Cool daylight', swatch: '#0E8FCB', paper: '#F4F8FC', sidebar: '#E7EEF5' },
  { id: 'parchment', label: 'Parchment', note: 'Ink on cream', swatch: '#9A4E2C', paper: '#FBF6EA', sidebar: '#E8DCC8' },
  { id: 'classic_dark', label: 'Classic Dark', note: 'Violet night', swatch: '#B57BFF', paper: '#140F1C', sidebar: '#0C0812' },
]

export function ThemePicker({ locked = false }: { locked?: boolean }) {
  const [theme, setTheme] = useState(() => getUiTheme())
  function choose(id: UiThemeId) {
    setUiTheme(id)
    setTheme(id)
  }
  return <>
    {!locked && <AccentPicker />}
    <div className="grid gap-2 px-6 py-5 grid-cols-2 min-[900px]:grid-cols-3">
      {THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          disabled={Boolean(locked)} aria-pressed={theme === t.id} onClick={() => choose(t.id)}
          className={`flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors ${
            theme === t.id ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/0.35)]' : 'border-border/60 hover:border-primary/40'
          }`}
        >
          <span className="grid h-12 w-16 shrink-0 grid-cols-[14px_1fr] overflow-hidden rounded-lg border border-black/15" style={{ background: t.paper }}>
            <span style={{ background: t.sidebar }} />
            <span className="flex flex-col justify-end gap-1 p-1.5">
              <span className="h-1.5 w-7 rounded-full opacity-40" style={{ background: t.swatch }} />
              <span className="h-2.5 rounded-sm" style={{ background: t.swatch }} />
            </span>
          </span>
          <span>
            <span className="block text-[13px] font-semibold text-foreground">{t.label}</span>
            <span className="block text-[11px] text-muted-foreground">{t.note}</span>
          </span>
        </button>
      ))}
    </div>
  </>
}

export function ThemeMenu() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const policy = useAppPolicy()
  if (policy.lockTheme) return null
  return <>
    <button type="button" className="head-tool appearance-button"
      title="Appearance" aria-label="Appearance" onClick={() => {
        setOpen(true)
        dialog.current?.showModal()
      }}>
      <Palette className="size-[18px]" />
    </button>
    <dialog ref={dialog} aria-label="Appearance" className="m-auto max-h-[88vh] w-[min(790px,94vw)] overflow-auto rounded-2xl border border-border bg-card text-foreground backdrop:bg-black/50"
      onClose={() => setOpen(false)}>
      <div className="sticky top-0 z-10 flex items-center border-b border-border bg-card px-6 py-4">
        <h2 className="font-display text-xl">Appearance</h2>
        <button aria-label="Close appearance" className="ml-auto rounded-md p-1.5 hover:bg-secondary" onClick={() => dialog.current?.close()}><X className="size-4" /></button>
      </div>
      {open && <ThemePicker />}
    </dialog>
  </>
}
