import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Layers, Monitor, Pause, Play, RefreshCw, Square, Timer, Trash2, Gauge, Undo2 } from 'lucide-react'

import { DocumentTarget } from '@/components/DocumentTarget'
import { useDocsConnected } from '@/lib/google-docs'
import { DraftTools, Recovery, RunningText } from '@/components/DraftTools'
import { useControls } from '@/lib/preferences'
import { LiveShortcutsMenu } from '@/components/LiveShortcutsMenu'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/auth'
import { useAppPolicy } from '@/lib/app-policy'
import { py } from '@/lib/ipc'
import { setLiveDraft, useQueue, useDraftRevision, useLiveDraft } from '@/lib/live-draft'
import {
  clampWpm,
  loadAppWpm,
  saveAppWpm,
  estimatedMinutes,
  KEY_LIVE_DELAY_MS,
  KEY_LIVE_WPM,
  LIVE_DELAY_PRESETS,
  LIVE_WPM_MAX,
  LIVE_WPM_MIN,
  LIVE_WPM_PRESETS,
  loadSavedDelayMs,
  loadSavedWpm,
} from '@/lib/live-speed'
import {
  listTargetWindows,
  type TargetWindowInfo,
} from '@/lib/typing-engine'
import {
  KEY_AUTO_REPAIR,
  KEY_MISTAKES,
  useDestination,
  selectDestination,
  liveTiming,
  type Destination,
  KEY_THINKING_PAUSES,
  startSavedTypingSession,
  stopTypingSession,
  toggleTypingSessionPause,
  useTypingSession,
} from '@/lib/typing-session'

interface LiveProps {
  onStatus: (message: string, progress?: number) => void
}


export function Live({ onStatus }: LiveProps) {
  const session = useTypingSession()
  const policy = useAppPolicy()
  const { isAdmin } = useAuth()
  const { running, paused, countdownMs, wordIndex, wordTotal, currentWord, repairs } = session
  const text = useLiveDraft()
  const queue = useQueue()
  const { keys } = useControls()
  const revision = useDraftRevision()
  const [cleared, setCleared] = useState('')
  const [wpm, setWpm] = useState(() => loadSavedWpm())
  const [startDelayMs, setStartDelayMs] = useState(() => loadSavedDelayMs())
  const destination = useDestination()
  const connected = useDocsConnected()
  const background = destination.mode !== 'standard'
  const documentMode = destination.mode === 'word' || destination.mode === 'docs'
  const targetHwnd = destination.mode === 'standard' ? destination.hwnd : destination.mode === 'background' ? destination.field?.window ?? 0 : 0
  const [loading, setLoading] = useState(true)
  const [windows, setWindows] = useState<TargetWindowInfo[]>([])
  const [mistakesEnabled, setMistakesEnabled] = useState(() => {
    try {
      return localStorage.getItem(KEY_MISTAKES) === '1'
    } catch {
      return false
    }
  })
  const [thinkingPauses, setThinkingPauses] = useState(() => {
    try {
      return localStorage.getItem(KEY_THINKING_PAUSES) === '1'
    } catch {
      return false
    }
  })
  const [autoRepair, setAutoRepair] = useState(() => {
    try {
      return localStorage.getItem(KEY_AUTO_REPAIR) !== '0'
    } catch {
      return true
    }
  })
  const [lastMessage, setLastMessage] = useState<string | null>(null)

  const { chars, words } = useMemo(() => {
    const c = Array.from(text).length
    const w = text.trim() ? text.trim().split(/\s+/).length : 0
    return { chars: c, words: w }
  }, [text])

  const refreshWindows = useCallback(async () => {
    setLoading(true)
    try {
      const list = await listTargetWindows()
      setWindows(list)
    } catch {
      setWindows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshWindows()
  }, [refreshWindows])

  useEffect(() => {
    setWpm(loadSavedWpm())
    setStartDelayMs(loadSavedDelayMs())
    setCleared('')
  }, [revision])

  const beginTyping = useCallback(async (source?: string) => {
    setLastMessage(null)
    try {
      await startSavedTypingSession(policy, isAdmin, source)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setLastMessage(msg)
      onStatus(msg, 0)
    }
  }, [isAdmin, onStatus, policy])

  const stopTyping = useCallback(async () => {
    try {
      await stopTypingSession()
      onStatus('Stopped.', 0)
    } finally {
      setLastMessage('Stopped.')
    }
  }, [onStatus])

  const togglePause = useCallback(async () => {
    await toggleTypingSessionPause()
    const now = !paused
    onStatus(now ? 'Paused' : 'Resumed typing', running ? 0.5 : 0)
  }, [onStatus, paused, running])

  const recordPractice = useCallback(async () => {
    if (!text.trim()) {
      onStatus('Paste text first before recording stats.', 0)
      return
    }
    try {
      await py('analytics.record', { text, source: 'live-practice' })
      onStatus(`Recorded ${words} words / ${chars} chars`, 1)
      window.setTimeout(() => onStatus('Ready', 0), 1800)
    } catch (e) {
      onStatus(`Could not record stats: ${e instanceof Error ? e.message : String(e)}`, 0)
    }
  }, [chars, onStatus, text, words])

  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus

  useEffect(() => {
    if (session.running) { setLastMessage(null); return }
    if (session.error) setLastMessage(session.error)
    onStatusRef.current(session.message, 0)
  }, [session.error, session.message, session.running])

  const sessionMatchesDraft = session.sourceText === text.trimEnd()
  const doneWords = running || sessionMatchesDraft ? wordIndex : 0
  const goalWords = running ? wordTotal : words
  const progressPct = running && session.total
    ? Math.min(100, Math.round(session.typed / session.total * 100))
    : goalWords > 0 ? Math.round((doneWords / goalWords) * 100) : 0

  const available = background ? windows.filter(w => w.background) : windows
  const picked = available.find(w => w.hwnd === targetHwnd && (destination.mode === 'standard' ? w.pid === destination.pid && (!destination.title || destination.title === w.title) :
    (destination.mode === 'background' && w.background?.field === destination.field?.field && w.background?.pid === destination.field?.pid)))
  const targetTitle = documentMode ? destination.mode : picked?.title ?? 'focused window'
  const needsChoice = destination.mode === 'docs' ? !connected || !destination.choice
    : destination.mode === 'word' ? !destination.window : !picked && (background || targetHwnd !== 0)

  const setWpmPersisted = (next: number) => {
    const v = clampWpm(next)
    setWpm(v)
    saveAppWpm(targetTitle, v)
    try {
      localStorage.setItem(KEY_LIVE_WPM, String(v))
    } catch {
      /* ignore */
    }
  }

  const setDelayPersisted = (ms: number) => {
    const v = Math.min(30_000, Math.max(0, Math.round(ms)))
    setStartDelayMs(v)
    try {
      localStorage.setItem(KEY_LIVE_DELAY_MS, String(v))
    } catch {
      /* ignore */
    }
  }

  const choose = (next: Destination) => {
    selectDestination(next)
    setLastMessage(null)
    const id = next.mode === 'standard' ? next.hwnd : next.mode === 'background' ? next.field?.window : undefined
    const remembered = loadAppWpm(next.mode === 'word' || next.mode === 'docs' ? next.mode : windows.find(w => w.hwnd === id)?.title ?? 'focused window')
    if (remembered != null) {
      setWpm(remembered)
      try { localStorage.setItem(KEY_LIVE_WPM, String(remembered)) } catch { /* session only */ }
    }
  }

  const timing = liveTiming(policy, isAdmin, wpm, startDelayMs)
  const eta = estimatedMinutes(running ? session.total - session.typed : chars, timing.wpm, running ? countdownMs : timing.startDelayMs)
  const options = [
    { label: 'Thinking pauses', value: thinkingPauses, change: setThinkingPauses, key: KEY_THINKING_PAUSES },
    { label: 'Human typos', value: mistakesEnabled, change: setMistakesEnabled, key: KEY_MISTAKES },
    { label: 'Auto-fix deletions', value: autoRepair, change: setAutoRepair, key: KEY_AUTO_REPAIR },
  ]
  const status = !running ? (lastMessage || (needsChoice ? 'Choose a destination' : text.trim() ? 'Ready to type' : 'Add text to begin'))
    : paused ? 'Paused' : countdownMs > 0 ? 'Starting in ' + (countdownMs / 1000).toFixed(1) + 's'
    : background ? 'Typing in background' : 'Typing'
  const inputStyle = 'w-full min-w-0 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-[13px] text-foreground focus-visible:outline-primary disabled:opacity-60'
  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className={cn('size-2 shrink-0 rounded-full', paused ? 'bg-amber-400' : running ? 'bg-emerald-400' : 'bg-primary')} />
          <span role="status" className="font-medium">{status}</span>
          {running && currentWord && <span className="truncate text-muted-foreground"> · {currentWord.slice(0, 80)}</span>}
        </div>
        <LiveShortcutsMenu />
      </div>
      {!running && <Recovery onContinue={rest => void beginTyping(rest)} />}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        <div className="mx-auto grid min-h-full max-w-[1360px] gap-4 @[760px]:grid-cols-[minmax(0,1fr)_320px] @[1100px]:grid-cols-[minmax(0,1fr)_360px]">
          <Card className="flex min-h-[185px] min-w-0 flex-col overflow-hidden @[760px]:sticky @[760px]:top-0 @[760px]:h-[calc(100dvh-246px)]">
            <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
              <FileText className="hidden size-4 text-primary @[520px]:block" />
              <h2 className="hidden text-sm font-semibold @[520px]:block">Draft</h2>
              <div className="ml-auto flex items-center gap-1">
                <DraftTools running={running} />
                {cleared && !text && !running ?
                  <Button size="sm" variant="ghost" onClick={() => { setLiveDraft(cleared); setCleared('') }}>
                    <Undo2 className="size-4" /> Undo clear
                  </Button> :
                  <Button size="sm" variant="ghost" disabled={running || !text} onClick={() => { setCleared(text); setLiveDraft('') }}>
                    <Trash2 className="size-3.5" /> Clear
                  </Button>}
              </div>
            </div>
            {queue.length > 0 && <p role="status" className="bg-primary/10 px-5 py-2 text-xs text-primary">{queue.length} queued · Next up · {queue[0].text.slice(0, 42)}</p>}
            {running ? <RunningText text={session.sourceText} typed={session.typed} /> : <textarea
              aria-label="Source text"
              value={text}
              onChange={e => { setCleared(''); setLiveDraft(e.target.value, true) }}
              readOnly={running}
              placeholder="Write or paste your text here…"
              className="min-h-20 flex-1 resize-none bg-transparent px-5 py-5 text-[16px] leading-[1.85] text-foreground outline-none placeholder:text-muted-foreground/75 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            />}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 px-4 py-3 text-xs tabular-nums text-muted-foreground">
              <span>{words.toLocaleString()} words</span>
              <span>{chars.toLocaleString()} characters</span>
              <button className="ml-auto hover:text-foreground disabled:opacity-50" disabled={running || !text.trim()} onClick={() => void recordPractice()}>Record stats</button>
            </div>
          </Card>

          <Card className="min-w-0 self-start divide-y divide-border/70">
            <section className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Destination</h2>
                {!documentMode && <button type="button" disabled={running || loading} onClick={() => void refreshWindows()} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
                  <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> Refresh
                </button>}
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary/70 p-1" role="group" aria-label="Typing mode">
                {(['standard', 'background', 'word', 'docs'] as const).map(mode => {
                  const Icon = mode === 'standard' ? Monitor : mode === 'background' ? Layers : FileText
                  return (
                    <button key={mode} disabled={running} aria-pressed={destination.mode === mode}
                      className={cn('flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold capitalize transition-colors',
                        destination.mode === mode ? 'bg-card text-primary shadow-sm ring-1 ring-primary/30' : 'text-muted-foreground hover:text-foreground')}
                      onClick={() => {
                        if (destination.mode !== mode) {
                          choose(mode === 'standard' ? { mode, hwnd: 0 } : { mode })
                          if (mode === 'standard' || mode === 'background') void refreshWindows()
                        }
                      }}>
                      <Icon className="size-4" /> {mode === 'docs' ? 'Google Docs' : mode}
                    </button>
                  )
                })}
              </div>
              {documentMode ? <DocumentTarget key={destination.mode} destination={destination} choose={choose} running={running} inputStyle={inputStyle} /> : <>
              <select aria-label="Target window" className={inputStyle} disabled={running || loading}
                value={picked?.hwnd ?? 0}
                onChange={e => {
                  const hwnd = e.target.value === '-1' ? 0 : Number(e.target.value)
                  const row = available.find(w => w.hwnd === hwnd)
                  choose(background ? { mode: 'background', field: row?.background ?? undefined, title: row?.title } : { mode: 'standard', hwnd, pid: row?.pid, title: row?.title })
                }}>
                <option value={0}>{!background && needsChoice ? 'Window changed · choose again' : loading ? 'Finding windows…' : background ? 'Choose an editor…' : 'Focused window after countdown'}</option>
                {!background && needsChoice && <option value="-1">Use focused window</option>}
                {available.map(w => <option key={w.hwnd} value={w.hwnd}>{w.title}</option>)}
              </select>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {background ? !loading && !available.length
                  ? 'No compatible editor found. Open a writable Windows text editor with one multiline field and refresh. For Word or Google Docs, use the buttons above.'
                  : 'Place the cursor in the editor first. You can work in another window while Scribble types. Moving the cursor stops the run.'
                  : 'Select the open window with the tab you want active. Keep it in focus while typing.'}
              </p>
              </>}
            </section>
            <section className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <Gauge className="size-4 text-primary" />
                <label className="text-sm font-semibold" htmlFor="speed-input">Speed</label>
                <input id="speed-input" type="number" min={LIVE_WPM_MIN} max={LIVE_WPM_MAX} key={wpm} defaultValue={wpm}
                  disabled={running} onBlur={e => {
                    const speed = e.target.value ? clampWpm(Number(e.target.value)) : wpm
                    e.target.value = String(speed)
                    setWpmPersisted(speed)
                  }}
                  onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  className="ml-auto w-[72px] rounded-lg border border-border bg-secondary/50 px-2 py-1 text-right text-sm tabular-nums" />
                <span className="text-xs text-muted-foreground">WPM</span>
              </div>
              <input type="range" aria-label="Typing speed" min={LIVE_WPM_MIN} max={LIVE_WPM_MAX} step={5} value={wpm}
                disabled={running} onChange={e => setWpmPersisted(Number(e.target.value))} className="block w-full accent-primary" />
              <select aria-label="Speed preset" className={inputStyle} disabled={running} value={LIVE_WPM_PRESETS.some(p => p.wpm === wpm) ? wpm : ''}
                onChange={e => setWpmPersisted(Number(e.target.value))}>
                <option value="" disabled>Custom speed</option>
                {LIVE_WPM_PRESETS.map(p => <option key={p.id} value={p.wpm}>{p.label} · {p.wpm} WPM</option>)}
              </select>
              <div className="flex items-center gap-2">
                <Timer className="size-4 text-primary" />
                <label htmlFor="delay" className="text-sm font-medium">Countdown</label>
                <select id="delay" className={cn(inputStyle, 'ml-auto w-auto')} disabled={running} value={startDelayMs} onChange={e => setDelayPersisted(Number(e.target.value))}>
                  {LIVE_DELAY_PRESETS.map(p => <option key={p.ms} value={p.ms}>{p.label}</option>)}
                </select>
              </div>
            </section>
            <section className="space-y-3 p-4">
              {options.map(option => (
                <label key={option.key} className="flex items-center justify-between gap-2 text-[13px] has-disabled:text-muted-foreground">
                  {option.label}
                  <input type="checkbox" className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/35 transition-colors after:absolute after:top-1 after:left-1 after:size-3 after:rounded-full after:bg-foreground after:transition-transform checked:bg-primary checked:after:translate-x-4 checked:after:bg-primary-foreground disabled:cursor-default disabled:opacity-40" disabled={running || (background && option.key !== KEY_THINKING_PAUSES) || (policy.forceRepair && option.key === KEY_AUTO_REPAIR) || (!policy.allowTypos && option.key === KEY_MISTAKES) || (!policy.allowPauses && option.key === KEY_THINKING_PAUSES)}
                    checked={option.key === KEY_MISTAKES ? !background && policy.allowTypos && option.value
                      : option.key === KEY_THINKING_PAUSES ? policy.allowPauses && option.value
                      : !background && (option.value || policy.forceRepair)}
                    onChange={e => {
                      const checked = e.target.checked
                      option.change(checked)
                      try { localStorage.setItem(option.key, checked ? '1' : '0') } catch { /* session only */ }
                    }} />
                </label>
              ))}
              {background && <p className="text-xs text-muted-foreground">Typos and deletion repair require Standard mode.</p>}
            </section>
          </Card>
        </div>
      </div>

      <footer className="border-t border-border bg-card/80 px-5 py-3">
        <div className="mx-auto flex max-w-[1360px] items-center gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex justify-between gap-2 text-xs tabular-nums">
              <span className="truncate">{doneWords.toLocaleString()} / {goalWords.toLocaleString()} words {repairs > 0 && running && ' · ' + repairs + ' repairs'}</span>
              <span className="shrink-0 text-muted-foreground">{running ? progressPct + '% · ' + eta + ' left' : 'Est. ' + eta}</span>
            </div>
            <div role="progressbar" aria-label="Typing progress" aria-valuenow={progressPct} className="h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: progressPct + '%' }} />
            </div>
          </div>
          {running ? <div className="flex gap-2">
            <Button variant="secondary" onClick={() => void togglePause()}>{paused ? <Play /> : <Pause />}{paused ? 'Resume' : 'Pause'} <kbd className="hidden text-xs opacity-70 @[600px]:inline">F{keys[2]}</kbd></Button>
            <Button variant="destructive" onClick={() => void stopTyping()}><Square /> Stop <kbd className="hidden text-xs opacity-70 @[600px]:inline">F{keys[1]}</kbd></Button>
          </div> :
          <Button className="h-10 rounded-xl px-5 font-semibold" onClick={() => void beginTyping()} disabled={!text.trim() || needsChoice || loading}>
            <Play className="fill-current" /> Start typing <kbd className="rounded border border-current/30 px-1.5 text-xs">F{keys[0]}</kbd>
          </Button>}
        </div>
      </footer>
    </div>
  )
}
