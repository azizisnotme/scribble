import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppPolicy } from '@/lib/app-policy'
import { applyControls, toast, useControls } from '@/lib/preferences'
import { STORAGE_ERROR_EVENT, storageGetString, storageSetString } from '@/lib/storage'
import { initUiTheme } from '@/lib/theme'
import { useTypingRunning } from '@/lib/typing-session'

export function ControlsPanel() {
  const policy = useAppPolicy()
  const saved = useControls()
  const [keys, setKeys] = useState(saved.keys)
  const [corner, setCorner] = useState(saved.corner)
  const [backgroundPlayer, setBackgroundPlayer] = useState(Boolean(saved.backgroundPlayer))
  const [error, setError] = useState('')
  const running = useTypingRunning()
  const conflict = new Set(keys).size !== 3
  return <Card className="space-y-4 p-5">
    <h2 className="text-base font-semibold">Typing controls</h2>
    <div className="grid grid-cols-3 gap-3">
      {['Start','Stop','Pause / resume'].map((label, i) => <label key={label} className="space-y-1.5 text-xs text-muted-foreground">
        <span>{label}</span>
        <select className="desk-field" value={keys[i]} disabled={!policy.hotkeysOn || running} onChange={e => {
          setError('')
          setKeys(keys.map((key, index) => i === index ? Number(e.target.value) : key))
        }}>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n+1}>F{n+1}</option>)}</select>
      </label>)}
    </div>
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>Floating mini-player<span className="block text-xs text-muted-foreground">Shows progress and controls above other windows during Standard typing.</span></span>
      <select className="rounded-lg bg-secondary p-2 text-xs capitalize" disabled={!policy.overlayOn} value={corner} onChange={e => setCorner(e.target.value)}>
        {['bottom-right','bottom-left','top-right','top-left','off'].map(v => <option key={v} value={v}>{v.replace('-', ' ')}</option>)}
      </select>
    </label>
    <label className="flex items-center gap-2 text-sm has-disabled:text-muted-foreground">
      <input type="checkbox" className="size-4 accent-primary" disabled={!policy.overlayOn || corner === 'off'}
        checked={backgroundPlayer} onChange={e => setBackgroundPlayer(e.target.checked)} />
      Also show the mini-player during background typing
    </label>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={running || conflict} onClick={async () => {
        try {
          await applyControls(policy.hotkeysOn, { keys, corner, backgroundPlayer })
          setError('')
          toast('Typing controls saved.')
        } catch (e) { setError(String(e)) }
      }}>Save controls</Button>
      <Button size="sm" variant="ghost" onClick={() => { setKeys([9,10,11]); setCorner('off'); setBackgroundPlayer(false); setError('') }}>Defaults</Button>
      <span className="text-xs text-muted-foreground">{running ? 'Finish the run to save changes.' : !policy.hotkeysOn ? 'Your workspace has disabled shortcuts.' : ''}</span>
    </div>
    {(conflict || error) && <p role="alert" className="text-sm text-destructive">{conflict ? 'Choose three different keys.' : error}</p>}
  </Card>
}

export function AccentPicker() {
  const [hue, setHue] = useState(() => storageGetString('scribble_accent'))
  return <div className="flex flex-wrap items-center gap-3 px-6 pt-4">
    <span className="mr-2 text-xs font-medium">Accent</span>
    {['', '213','261','325','355','28','154','185'].map((value, i) => <button
      key={value} aria-pressed={hue === value} aria-label={['Theme default','Ocean','Iris','Rose','Red','Orange','Mint','Teal'][i]}
      className="h-6 min-w-6 rounded-full text-xs aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-2 aria-pressed:ring-offset-card"
      style={value ? { background: 'hsl(' + value + ' 78% 60%)' } : { paddingInline: 8 }}
      onClick={() => { storageSetString('scribble_accent', value); setHue(value); initUiTheme() }}>{!value && 'Default'}</button>)}
  </div>
}

export function Notifications() {
  const [message, setMessage] = useState('')
  useEffect(() => {
    let id = 0
    function show(e: Event) {
      setMessage(String((e as CustomEvent).detail))
      window.clearTimeout(id)
      id = window.setTimeout(() => setMessage(''), 5500)
    }
    window.addEventListener('scribble:toast', show)
    window.addEventListener(STORAGE_ERROR_EVENT, show)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('scribble:toast', show)
      window.removeEventListener(STORAGE_ERROR_EVENT, show)
    }
  }, [])
  return message ? <div role="status" className="fixed bottom-24 left-1/2 z-[100] flex w-max max-w-[min(90vw,500px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-primary/50 bg-card px-4 py-3 text-sm font-medium text-foreground shadow-xl">
    <Bell className="size-4 shrink-0 text-primary" />{message}
    <button className="rounded p-1 hover:bg-secondary" aria-label="Dismiss notification" onClick={() => setMessage('')}><X className="size-4" /></button>
  </div> : null
}
