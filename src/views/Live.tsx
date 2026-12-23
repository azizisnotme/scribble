import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Ellipsis, ChartColumn, ClipboardCopy, FileUp, PenLine, PictureInPicture2, ChevronDown, Maximize2, Minimize2, Minus, Plus, SlidersHorizontal, FileText, Layers, Monitor, Pause, Play, RefreshCw, Square, Timer, Trash2, Gauge, Undo2 } from 'lucide-react'

import { ControlPanel } from '@/components/ControlPanel'
import { DeskArt } from '@/components/DeskArt'
import { DocumentTarget } from '@/components/DocumentTarget'
import { useDocsConnected } from '@/lib/google-docs'
import { DraftTools, Recovery, RunningText } from '@/components/DraftTools'
import { setPlayer, toast, useControls } from '@/lib/preferences'
import { storageGetString, storageSetString } from '@/lib/storage'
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
  destinationLabel,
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
  const { keys, corner, backgroundPlayer } = useControls()
  const revision = useDraftRevision()
  const editor = useRef<HTMLTextAreaElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)
  const [focus, setFocus] = useState(false)
  const [fontSize, setFontSize] = useState(() => Math.min(28, Math.max(13, Number(storageGetString('scribble_editor_size')) || 17)))
  const zoom = (by: number) => {
    const value = Math.min(28, Math.max(13, fontSize + by))
    setFontSize(value)
    storageSetString('scribble_editor_size', String(value))
  }
  useEffect(() => {
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) setFocus(false)
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [])
  const [cleared, setCleared] = useState('')
  useEffect(() => {
    if (running || text) return
    function paste(event: ClipboardEvent) {
      const source = event.target
      if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return
      if (source instanceof Element && source.closest('input, textarea, select, [contenteditable]')) return
      const value = event.clipboardData?.getData('text/plain')
      if (!value || !editor.current || editor.current.value) return
      event.preventDefault()
      setCleared('')
      setLiveDraft(value, true)
      editor.current.focus()
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [running, text])
  const [wpm, setWpm] = useState(() => loadSavedWpm())
  const [startDelayMs, setStartDelayMs] = useState(() => loadSavedDelayMs())
  const destination = useDestination()
  const connected = useDocsConnected()
  const background = destination.mode !== 'standard'
  const playerOn = corner !== 'off' && (!background || Boolean(backgroundPlayer))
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
      toast('Paste text first before recording stats.')
      return
    }
    try {
      await py('analytics.record', { text, source: 'live-practice' })
      toast(`Recorded ${words} words and ${chars} characters.`)
    } catch (e) {
      toast(`Could not record stats. ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [chars, text, words])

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
  const progressPct = session.total ? Math.min(100, Math.floor(session.typed / session.total * 100)) : 0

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
  const eta = estimatedMinutes(running ? session.total - session.typed : chars, running ? session.wpm : timing.wpm, running ? countdownMs : timing.startDelayMs)
  const options = [
    { label: 'Thinking pauses', value: thinkingPauses, change: setThinkingPauses, key: KEY_THINKING_PAUSES },
    { label: 'Human typos', value: mistakesEnabled, change: setMistakesEnabled, key: KEY_MISTAKES },
    { label: 'Auto-fix deletions', value: autoRepair, change: setAutoRepair, key: KEY_AUTO_REPAIR },
  ]
  const status = !running ? (lastMessage || (needsChoice ? 'Choose a destination' : ''))
    : paused ? 'Paused' : countdownMs > 0 ? 'Starting in ' + (countdownMs / 1000).toFixed(1) + 's'
    : session.background ? 'Typing in background' : 'Typing'
  const target = running ? session.target : destinationLabel(destination)
  const destinationSummary = needsChoice && !background ? 'Choose a window'
    : destination.mode === 'standard' && !targetHwnd ? 'Focused window' : target
  const blocked = !isAdmin && (!policy.typingOn || policy.readOnly || policy.maintenanceOn)
  const issue = blocked ? 'Typing is disabled for this workspace.' : background && policy.forceRepair ? 'Auto-repair is required. Choose Standard mode.'
    : policy.maxChars && chars > policy.maxChars && Array.from(text.trimEnd()).length > policy.maxChars ? 'Shorten this draft to ' + policy.maxChars.toLocaleString() + ' characters.' : ''
  const fixedSpeed = !isAdmin && !!policy.defaultWpm
  const fixedDelay = !isAdmin && !!policy.defaultCountdownSec
  const maxSpeed = !isAdmin && policy.maxWpm ? Math.min(LIVE_WPM_MAX, policy.maxWpm) : LIVE_WPM_MAX
  const fill = (timing.wpm - LIVE_WPM_MIN) / Math.max(1, maxSpeed - LIVE_WPM_MIN) * 100
  const inputStyle = 'w-full min-w-0 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-[13px] text-foreground focus-visible:outline-primary disabled:opacity-60'
  return (
    <div className={cn('@container live-workspace flex h-full min-h-0 flex-col', focus && 'is-focused')}>
      {!running && <Recovery onContinue={rest => void beginTyping(rest)} />}
      <div className="live-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="live-grid">
          <Card className="editor-card flex min-h-0 min-w-0 flex-col overflow-hidden">
            <div className="editor-tools">
              <h2><PenLine className="size-[17px] text-primary"/>Draft</h2>
              {!focus && (text || running) && <div className="draft-stats">
                <span>{goalWords.toLocaleString()} {goalWords === 1 ? 'word' : 'words'}</span>
                <span className="long-count">· {(running ? session.total : chars).toLocaleString()} characters</span>
                {!running && <span>· Est. {eta}</span>}
              </div>}
              <div className="editor-actions ml-auto flex items-center">
                <DraftTools running={running} importButton={importButton} />
                {cleared && !text && !running && <Button aria-label="Undo clear" size="sm" variant="ghost" onClick={() => { setLiveDraft(cleared); setCleared('') }}>
                  <Undo2 className="size-4" /> Undo clear
                </Button>}
                <ControlPanel label="Draft options" icon={Ellipsis} position="draft">
                  <div className="flex items-center gap-2 px-2 py-1 text-[13px]">
                    Text size
                    <div className="ml-auto flex items-center gap-1">
                      <button disabled={fontSize <= 13} className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-40" onClick={() => zoom(-1)} aria-label="Decrease text size"><Minus className="size-3.5"/></button>
                      <button onClick={() => zoom(17 - fontSize)} title="Reset text size" className="hover:text-primary">{fontSize}px</button>
                      <button disabled={fontSize >= 28} className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-40" onClick={() => zoom(1)} aria-label="Increase text size"><Plus className="size-3.5"/></button>
                    </div>
                  </div>
                  {!running && text && <>
                    <button data-close-panel aria-label="Copy draft" onClick={async () => {
                      try { await navigator.clipboard.writeText(text); toast('Draft copied.') }
                      catch { toast('Could not copy. Select the text and press Ctrl+C.') }
                    }}><ClipboardCopy />Copy draft</button>
                    {policy.analyticsOn && <button data-close-panel disabled={!text.trim()} onClick={() => void recordPractice()}><ChartColumn />Record stats</button>}
                    <button data-close-panel aria-label="Clear draft" className="text-destructive" onClick={() => { setCleared(text); setLiveDraft('') }}>
                      <Trash2 />Clear draft
                    </button>
                  </>}
                </ControlPanel>
                <span className="mx-2 h-4 w-px bg-border" />
                <Button variant="ghost" size="icon" aria-pressed={focus} onClick={() => {
                    setFocus(!focus)
                    if (!focus) editor.current?.focus()
                  }}
                  aria-label={focus ? 'Show controls' : 'Focus mode'} title={focus ? 'Show controls (Esc)' : 'Hide settings to focus on writing'}>
                  {focus ? <Minimize2 /> : <Maximize2 />}
                </Button>
              </div>
            </div>
            {queue.length > 0 && <p role="status" className="bg-primary/10 px-5 py-2 text-xs text-primary">{queue.length} queued · Next up · {queue[0].text.slice(0, 42)}</p>}
            {running ? <RunningText fontSize={fontSize} text={session.sourceText} typed={session.typed} /> : <div className="writing-area">
              <textarea ref={editor}
                aria-label="Source text"
                style={{fontSize}}
                value={text}
                onChange={e => { setCleared(''); setLiveDraft(e.target.value, true) }}
                placeholder="Write or paste your text here…"
                className="h-full w-full resize-none bg-transparent px-6 py-5 leading-[1.8] text-foreground outline-none placeholder:text-muted-foreground/65"
              />
            {!text && !focus && <div className="blank-draft">
              <DeskArt />
              <h3>What should Scribble type?</h3>
              <p>Paste a draft with <kbd>Ctrl V</kbd> or start here.</p>
              <div className="blank-actions">
                <Button variant="secondary" onClick={() => editor.current?.focus()}><PenLine />Start writing</Button>
                <Button variant="outline" onClick={() => importButton.current?.click()} title="TXT, DOCX or PDF"><FileUp />Import file</Button>
              </div>
            </div>}
            </div>}
          </Card>
        </div>
      </div>

      <footer className="run-bar">
        {!running && (issue || lastMessage || needsChoice) && <p role="status" className={cn('run-message', (issue || session.error) && 'text-destructive')}>{issue || status}</p>}
        <div className="run-inner">
          <div className={cn('live-options', (running || focus) && 'hidden')}>
            <ControlPanel label="Destination" icon={background ? Layers : Monitor} position="target"
              value={destinationSummary} description={needsChoice ? undefined : target}
              inactive={running || focus} attention={needsChoice}>
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-[15px] font-bold"><Monitor className="size-4 text-primary" />Destination</h2>
                  {!documentMode && <button type="button" disabled={running || loading} onClick={() => void refreshWindows()} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
                    <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /> Refresh
                  </button>}
                </div>
                <div className="mode-grid grid grid-cols-2 gap-2" role="group" aria-label="Typing mode">
                  {(['standard', 'background', 'word', 'docs'] as const).map(mode => {
                    const Icon = mode === 'standard' ? Monitor : mode === 'background' ? Layers : FileText
                    return (
                      <button key={mode} disabled={running} aria-pressed={destination.mode === mode}
                        className={cn('flex items-center justify-start gap-2 rounded-lg border px-2.5 py-2.5 text-xs font-semibold capitalize transition-colors',
                          destination.mode === mode ? 'border-primary/65 bg-primary/15 text-primary' : 'border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-foreground')}
                        onClick={() => {
                          if (destination.mode !== mode) {
                            choose(mode === 'standard' ? { mode, hwnd: 0 } : { mode })
                            if (mode === 'standard' || mode === 'background') void refreshWindows()
                          }
                        }}>
                        {mode === 'word' ? <span aria-hidden="true" className="word-logo">W</span> : <Icon className={cn('size-4', mode === 'docs' && 'text-blue-400')} />} {mode === 'docs' ? 'Google Docs' : mode}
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
                  <option value={0}>{!background && needsChoice ? 'Window changed · choose again' : loading ? 'Finding windows…' : background ? 'Choose an editor…' : 'Focused window'}</option>
                  {!background && needsChoice && <option value="-1">Use focused window</option>}
                  {available.map(w => <option key={w.hwnd} value={w.hwnd}>{w.title}</option>)}
                </select>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {background ? !loading && !available.length
                    ? 'Place your cursor in an editable Windows text field and refresh, or choose Word or Google Docs above.'
                    : 'Place the cursor in the editor first. You can work in another window while Scribble types. Moving the cursor stops the run.'
                    : 'Keep the target tab focused throughout the run.'}
                </p>
                </>}
              </section>
            </ControlPanel>
            <ControlPanel label="Typing speed" icon={Gauge} position="speed" value={timing.wpm + ' WPM'} inactive={running || focus}>
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Gauge className="size-4 text-primary" />
                  <label className="text-[15px] font-bold" htmlFor="speed-input">Typing speed</label>
                  <input id="speed-input" type="number" min={LIVE_WPM_MIN} max={maxSpeed} key={timing.wpm} defaultValue={timing.wpm}
                    disabled={running || fixedSpeed} onBlur={e => {
                      const speed = e.target.value ? Math.min(maxSpeed, clampWpm(Number(e.target.value))) : timing.wpm
                      e.target.value = String(speed)
                      setWpmPersisted(speed)
                    }}
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                    className="ml-auto w-[72px] rounded-lg border border-border bg-secondary/50 px-2 py-1 text-right text-sm tabular-nums" />
                  <span className="text-xs text-muted-foreground">WPM</span>
                </div>
                <input type="range" aria-label="Typing speed" min={LIVE_WPM_MIN} max={maxSpeed} step={1} value={timing.wpm}
                  style={{backgroundSize: fill+'% 100%'}} disabled={running || fixedSpeed || maxSpeed <= LIVE_WPM_MIN}
                  onChange={e => setWpmPersisted(Number(e.target.value))} className="pace-range" />
                <div className="speed-presets">
                  {LIVE_WPM_PRESETS.filter(p => ['slow', 'normal', 'turbo'].includes(p.id)).map(p =>
                    <button key={p.id} disabled={running || fixedSpeed || p.wpm > maxSpeed} aria-pressed={p.wpm === timing.wpm}
                      title={p.wpm + ' WPM'} onClick={() => setWpmPersisted(p.wpm)}>{p.label}</button>)}
                  <label className="relative">
                    More <ChevronDown className="size-3"/>
                    <select aria-label="Speed preset" className="absolute inset-0 w-full opacity-0" disabled={running || fixedSpeed} value=""
                      onChange={e => setWpmPersisted(Number(e.target.value))}>
                      <option value="" disabled>Speed presets</option>
                      {LIVE_WPM_PRESETS.map(p => <option disabled={p.wpm > maxSpeed} key={p.id} value={p.wpm}>{p.label} · {p.wpm} WPM</option>)}
                    </select>
                  </label>
                </div>
                {(fixedSpeed || maxSpeed < LIVE_WPM_MAX) && <p className="text-xs text-muted-foreground">{fixedSpeed ? 'Workspace speed' : 'Workspace limit'} · {fixedSpeed ? timing.wpm : maxSpeed} WPM</p>}
              </section>
            </ControlPanel>
            <ControlPanel label="Countdown" icon={Timer} position="delay" inactive={running || focus}
              value={timing.startDelayMs ? timing.startDelayMs / 1000 + 's' : 'Instant'}>
              <h3 className="font-semibold">Start delay</h3>
              <p className="mt-1 text-xs text-muted-foreground">{fixedDelay ? 'Set by this workspace.' : 'Time to place your cursor before typing starts.'}</p>
              <div className="delay-grid">
                {LIVE_DELAY_PRESETS.map(p => <button key={p.ms} type="button" data-close-panel disabled={fixedDelay}
                  aria-pressed={timing.startDelayMs === p.ms} onClick={() => setDelayPersisted(p.ms)}>{p.label}</button>)}
              </div>
            </ControlPanel>
            <ControlPanel label="Typing options" icon={SlidersHorizontal} position="options" inactive={running || focus}>
              <h3 className="font-semibold">Typing behavior</h3>
              {options.map(option => (
                <label key={option.key} className="flex items-center justify-between gap-2 text-[13px] has-disabled:text-muted-foreground">
                  {option.label}
                  <input type="checkbox" className="shrink-0 disabled:cursor-default disabled:opacity-40" disabled={running || (background && option.key !== KEY_THINKING_PAUSES) || (policy.forceRepair && option.key === KEY_AUTO_REPAIR) || (!policy.allowTypos && option.key === KEY_MISTAKES) || (!policy.allowPauses && option.key === KEY_THINKING_PAUSES)}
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
              {policy.overlayOn && <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium">
                <PictureInPicture2 className="size-4 text-primary" /> {background ? 'Player for background runs' : 'Floating mini-player'}
                <input type="checkbox" checked={playerOn} className="player-switch ml-auto"
                  onChange={e => {
                    const enabled = e.target.checked
                    if (background) setPlayer(corner === 'off' ? 'bottom-right' : corner, enabled)
                    else setPlayer(enabled ? 'bottom-right' : 'off', false)
                  }}/>
              </label>}
            </ControlPanel>
          </div>
          {!running && focus && <div className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted-foreground">
            <span className="truncate" title={target}>{destinationSummary}</span>
            <span className="shrink-0">· {timing.wpm} WPM · {timing.startDelayMs / 1000}s</span>
          </div>}
          {running && <div className="min-w-0 flex-1 space-y-2">
            <div className="flex min-w-0 items-center gap-3 text-[13px]">
              <span className={cn('run-dot', paused ? 'bg-amber-400' : 'bg-emerald-400')} />
              <span role="status" className="font-semibold">{status}</span>
              <span className="truncate text-muted-foreground" title={target}>{target}</span>
              <span className="ml-auto shrink-0 text-xs tabular-nums">{eta} left</span>
            </div>
            <div className="flex justify-between gap-2 text-xs tabular-nums">
              <span className="truncate">{doneWords.toLocaleString()} / {goalWords.toLocaleString()} words {repairs > 0 && ' · ' + repairs + ' repairs'}{currentWord && ' · ' + currentWord.slice(0, 60)}</span>
              <span className="shrink-0 text-muted-foreground">{progressPct}%</span>
            </div>
            <div role="progressbar" aria-label="Typing progress" aria-valuenow={progressPct} className="h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: progressPct + '%' }} />
            </div>
          </div>}
          {running ? <div className="flex gap-2">
            <Button variant="secondary" onClick={() => void togglePause()}>{paused ? <Play /> : <Pause />}{paused ? 'Resume' : 'Pause'} <kbd className="hidden text-xs opacity-70 @[720px]:inline">{policy.hotkeysOn ? "F" + keys[2] : ""}</kbd></Button>
            <Button variant="destructive" onClick={() => void stopTyping()}><Square /> Stop <kbd className="hidden text-xs opacity-70 @[720px]:inline">{policy.hotkeysOn ? "F" + keys[1] : ""}</kbd></Button>
          </div> :
          <Button className="start-run rounded-xl font-bold" onClick={() => void beginTyping()} disabled={!text.trim() || needsChoice || loading || !!issue}>
            <Play className="fill-current" /> Start typing {policy.hotkeysOn && <kbd className="rounded-md bg-primary-foreground/10 px-1.5 py-0.5 text-xs">F{keys[0]}</kbd>}
          </Button>}
        </div>
      </footer>
    </div>
  )
}
