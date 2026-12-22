import { useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { Pause, Play, Square } from 'lucide-react'

import { cancelTyping, pauseTyping, readTypingProgress, type TypingCountdown, type TypingDone } from '@/lib/typing-engine'
import { initUiTheme } from '@/lib/theme'

export function CountdownHud() {
  const [seconds, setSeconds] = useState<number | null>(null)
  const [progress, setProgress] = useState(0)
  const [doneWords, setDoneWords] = useState(0)
  const [goalWords, setGoalWords] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const apply = (e?: StorageEvent) => {
      if (!e || e.key === 'scribble_ui_theme' || e.key === 'scribble_accent') initUiTheme()
    }
    apply()
    window.addEventListener('storage', apply)
    let stopTheme = () => {}
    void listen('ui://theme', () => apply()).then((stop) => {
      stopTheme = stop
    })
    return () => {
      window.removeEventListener('storage', apply)
      stopTheme()
    }
  }, [])

  useEffect(() => {
    const stops: Array<() => void> = []
    let disposed = false
    const keep = (stop: () => void) => { if (disposed) stop(); else stops.push(stop) }
    void listen<TypingCountdown>('typing://countdown', (event) => {
      const remaining = event.payload.remainingMs ?? (event.payload as { remaining_ms?: number }).remaining_ms ?? 0
      setSeconds(remaining > 0 ? Math.ceil(remaining / 1000) : null)
    }).then(keep)
    void listen('typing://progress', (event) => {
      const progress = readTypingProgress(event.payload)
      setSeconds(null)
      setProgress(Math.min(100, Math.floor(100 * progress.typed / Math.max(1, progress.total))))
      setDoneWords(progress.wordIndex)
      setGoalWords(progress.wordTotal)
      setPaused(progress.paused)
    }).then(keep)
    void listen<boolean>('typing://pause', (event) => {
      setPaused(Boolean(event.payload))
    }).then(keep)
    void listen<TypingDone>('typing://done', () => {
      setSeconds(null)
      setProgress(0)
      setDoneWords(0)
      setGoalWords(0)
      setPaused(false)
    }).then(keep)
    return () => {
      disposed = true
      for (const stop of stops) stop()
    }
  }, [])

  const counting = seconds != null
  if (!counting && goalWords === 0) return null
  return <div className="flex h-screen w-screen items-center bg-transparent p-4">
    <div className="w-full rounded-[20px] border border-primary/50 bg-card p-4 text-card-foreground shadow-lg">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold">
        <span className={'size-2 rounded-full ' + (paused ? 'bg-amber-400' : 'bg-primary')} />
        {paused ? 'Paused' : counting ? 'Starting soon' : 'Scribble is typing'}
        {!counting && <span className="ml-auto font-normal tabular-nums text-muted-foreground">{doneWords} / {goalWords} words</span>}
      </div>
      <div className="flex items-center gap-2">
        <strong className="mr-auto text-3xl font-semibold tracking-tight tabular-nums">{counting ? seconds + 's' : progress + '%'}</strong>
        <button className="flex h-10 items-center gap-2 rounded-lg bg-secondary px-3 text-sm font-semibold hover:bg-secondary/80"
          onClick={() => void pauseTyping()}>
          {paused ? <Play className="size-4"/> : <Pause className="size-4"/>}{paused ? 'Resume' : 'Pause'}
        </button>
        <button className="flex h-10 items-center gap-2 rounded-lg bg-destructive px-3 text-sm font-semibold text-destructive-foreground hover:opacity-90"
          onClick={() => void cancelTyping()}><Square className="size-4"/>Stop</button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className={'h-full rounded-full transition-[width] ' + (paused ? 'bg-amber-400' : 'bg-primary')} style={{width: counting ? '100%' : progress + '%'}}/>
      </div>
    </div>
  </div>

}
