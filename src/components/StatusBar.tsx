import { CircleAlert, CircleCheck, Pause, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { stopTypingSession, toggleTypingSessionPause, useTypingSession } from '@/lib/typing-session'
import { useControls } from '@/lib/preferences'
import { useAppPolicy } from '@/lib/app-policy'
import { cn } from '@/lib/utils'

interface StatusBarProps {
  message?: string
  onOpenLive?: () => void
}

export function StatusBar({ message = 'Ready', onOpenLive }: StatusBarProps) {
  const session = useTypingSession()
  const {keys} = useControls()
  const {hotkeysOn} = useAppPolicy()
  const pct = Math.floor(session.typed * 100 / Math.max(1, session.total))
  const counting = session.countdownMs > 0
  const label = session.paused ? 'Paused' : counting ? 'Starting in ' + Math.ceil(session.countdownMs / 1000) + 's' : session.background ? 'Background typing' : 'Typing'
  if (!session.running) return <footer className="flex h-10 shrink-0 items-center gap-2 border-t border-border bg-sidebar px-5 text-xs text-muted-foreground">
    {session.error ? <CircleAlert className="size-4 text-destructive" /> : <CircleCheck className="size-4 text-primary" />}
    <span className="flex-1 truncate" title={session.error || message}>{session.error || message}</span>
    {onOpenLive && <button className="flex items-center gap-2 font-semibold hover:text-primary" onClick={onOpenLive}>
      {session.error ? 'Review in Live' : 'Open Live'} {hotkeysOn && <span className="font-normal text-muted-foreground">· F{keys[0]} starts typing</span>}
    </button>}
  </footer>
  return <footer className={cn('relative flex shrink-0 items-center gap-3 border-t px-5 py-3', session.paused ? 'border-amber-400/40 bg-amber-400/10' : 'border-primary/40 bg-primary/10')}>
    <strong className="text-xl tabular-nums">{pct}%</strong>
    <button className="min-w-0 flex-1 truncate text-left hover:underline" title={session.target} onClick={onOpenLive}>
      <span className="block truncate text-sm font-semibold" role="status">{label} · {session.target}</span>
      <span className="text-xs tabular-nums text-muted-foreground">{session.wordIndex} / {session.wordTotal} words · {session.wpm} WPM</span>
    </button>
    <Button variant="secondary" onClick={() => void toggleTypingSessionPause()}>
      {session.paused ? <Play /> : <Pause />}{session.paused ? 'Resume' : 'Pause'} {hotkeysOn && <kbd className="text-xs opacity-70">F{keys[2]}</kbd>}
    </Button>
    <Button variant="destructive" onClick={() => void stopTypingSession()}><Square /> Stop {hotkeysOn && <kbd className="text-xs opacity-70">F{keys[1]}</kbd>}</Button>
    <div className="absolute inset-x-0 bottom-0 h-1 bg-secondary"><div className="h-full bg-primary transition-[width]" style={{width:pct + '%'}} /></div>
  </footer>
}
