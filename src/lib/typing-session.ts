import { useSyncExternalStore } from 'react'

import { docsToken, type DocsChoice } from '@/lib/google-docs'
import { py } from '@/lib/ipc'
import type { AppPolicy } from '@/lib/app-policy'
import { beginCheckpoint, discardRecovery, liveDraftSnapshot, loadQueuedDraft, rememberDraft, saveOffset } from '@/lib/live-draft'
import { loadSavedDelayMs, loadSavedWpm } from '@/lib/live-speed'
import {
  cancelTyping,
  pauseTyping,
  startTyping,
  type WordWindow,
  type BackgroundField,
  type TypingDone,
  type TypingProgress,
  type TypingStartOptions,
} from '@/lib/typing-engine'

export const KEY_AUTO_REPAIR = 'scribble_live_auto_repair'
// Windows may reuse handles. Never restore a destination across launches.
export type Destination =
  | { mode: 'standard'; hwnd: number; pid?: number; title?: string }
  | { mode: 'background'; field?: BackgroundField; title?: string }
  | { mode: 'word'; window?: WordWindow }
  | { mode: 'docs'; choice?: DocsChoice }
let destination: Destination = { mode: 'standard', hwnd: 0 }

export function getDestination() {
  return destination
}

export function selectDestination(next: Destination) {
  destination = next
  listeners.forEach(listener => listener())
}

export function useDestination() {
  return useSyncExternalStore(subscribe, getDestination)
}

export function destinationOptions(selected: Destination): TypingStartOptions {
  if (selected.mode === 'standard') return { targetWindowHwnd: selected.hwnd, targetPid: selected.pid, targetWindowTitle: selected.title }
  if (selected.mode === 'word') {
    if (!selected.window) throw new Error('Choose an open Word document in Live first.')
    return { document: { kind: 'word', ...selected.window }, autoRepair: false, mistakesEnabled: false }
  }
  if (selected.mode === 'docs') {
    if (!selected.choice) throw new Error('Choose a Google Docs tab in Live first.')
    const { id, tab } = selected.choice
    return { document: { kind: 'docs', id, tab, token: docsToken() }, autoRepair: false, mistakesEnabled: false }
  }
  if (!selected.field) throw new Error('Choose a compatible background editor in Live first.')
  return { background: selected.field, autoRepair: false, mistakesEnabled: false }
}

export const KEY_MISTAKES = 'scribble_live_mistakes'
export const KEY_THINKING_PAUSES = 'scribble_live_thinking_pauses'
export const MAX_TYPING_CHARS = 100_000

export function destinationLabel(selected: Destination) {
  switch (selected.mode) {
    case 'docs': return selected.choice ? selected.choice.title + ' / ' + selected.choice.label : 'Choose a Google Docs tab'
    case 'word': return selected.window?.name ?? 'Choose a Word document'
    case 'background': return selected.title || 'Choose a background editor'
    case 'standard': return selected.title || 'Focused window after countdown'
  }
}

export interface TypingSessionState {
  wpm: number
  target: string
  background: boolean
  sourceText: string
  running: boolean
  paused: boolean
  countdownMs: number
  typed: number
  total: number
  wordIndex: number
  wordTotal: number
  currentWord: string
  repairs: number
  message: string
  error: string | null
}

const initialState: TypingSessionState = {
  wpm: 0,
  target: '',
  background: false,
  sourceText: '',
  running: false,
  paused: false,
  countdownMs: 0,
  typed: 0,
  total: 0,
  wordIndex: 0,
  wordTotal: 0,
  currentWord: '',
  repairs: 0,
  message: 'Ready',
  error: null,
}

let state = initialState
let activeText = ''
let liveRun = false
let lastOffset = 0
const listeners = new Set<() => void>()
const finishWaiters = new Set<(reason: TypingDone['reason']) => void>()

function settleWaiters(reason: TypingDone['reason']): void {
  finishWaiters.forEach((resolve) => resolve(reason))
  finishWaiters.clear()
}

/** Resolves when the current run ends: completed, cancelled, or error. */
export function waitForTypingSession(): Promise<TypingDone['reason']> {
  if (!state.running) return Promise.resolve('completed')
  return new Promise((resolve) => finishWaiters.add(resolve))
}

function update(patch: Partial<TypingSessionState>): void {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function typingSessionSnapshot(): TypingSessionState {
  return state
}

export function useTypingSession(): TypingSessionState {
  return useSyncExternalStore(subscribe, typingSessionSnapshot, typingSessionSnapshot)
}

export function useTypingRunning(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.running,
    () => state.running,
  )
}

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export async function startTypingSession(text: string, options: TypingStartOptions, live = false): Promise<void> {
  const payload = text.replace(/\r\n?/g, '\n').trimEnd()
  if (!payload.trim()) throw new Error('Paste source text first.')
  const total = Array.from(payload).length
  if (total > MAX_TYPING_CHARS) {
    throw new Error(`Text is too long. Scribble supports up to ${MAX_TYPING_CHARS.toLocaleString()} characters per run.`)
  }
  if (state.running) throw new Error('A typing session is already running.')

  liveRun = live
  lastOffset = 0
  activeText = payload
  update({
    sourceText: payload,
    wpm: options.wpm ?? 220,
    target: destinationLabel(destination),
    background: Boolean(options.document || options.background),
    running: true,
    paused: false,
    countdownMs: options.startDelayMs ?? 0,
    typed: 0,
    total,
    wordIndex: 0,
    wordTotal: payload.trim().split(/\s+/).length,
    currentWord: '',
    repairs: 0,
    message: options.startDelayMs ? 'Starting countdown…' : 'Starting…',
    error: null,
  })

  try {
    if (live) {
      rememberDraft()
      beginCheckpoint(payload)
    }
    await startTyping(payload, options)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    update({ running: false, paused: false, countdownMs: 0, message: `Failed to start: ${message}`, error: message })
    liveRun = false
    activeText = ''
    settleWaiters('error')
    throw error
  }
}

export function liveTiming(policy?: AppPolicy, admin = false, wpm = loadSavedWpm(), delay = loadSavedDelayMs()) {
  const speed = !admin && policy?.defaultWpm ? policy.defaultWpm : wpm
  return {
    wpm: !admin && policy?.maxWpm ? Math.min(policy.maxWpm, speed) : speed,
    startDelayMs: !admin && policy?.defaultCountdownSec ? Math.min(30000, policy.defaultCountdownSec * 1000) : delay,
  }
}

export async function startSavedTypingSession(policy?: AppPolicy, admin = false, source = liveDraftSnapshot()): Promise<void> {
  if (!admin && policy && (!policy.liveOn || !policy.typingOn || policy.readOnly || policy.maintenanceOn)) {
    throw new Error('Typing is unavailable under the current workspace settings.')
  }
  const text = source.replace(/\r\n?/g, '\n')
  if (policy?.maxChars && Array.from(text.trimEnd()).length > policy.maxChars) {
    throw new Error('This workspace allows ' + policy.maxChars.toLocaleString() + ' characters per run. Shorten the draft first.')
  }
  if (destination.mode !== 'standard' && policy?.forceRepair) {
    throw new Error('This workspace requires auto-repair. Choose Standard mode.')
  }
  await startTypingSession(text, {
    ...liveTiming(policy, admin),
    autoRepair: policy?.forceRepair || read(KEY_AUTO_REPAIR) !== '0',
    mistakesEnabled: policy?.allowTypos !== false && read(KEY_MISTAKES) === '1',
    thinkingPauses: policy?.allowPauses !== false && read(KEY_THINKING_PAUSES) === '1',
    mistakeChance: 0.02,
    ...destinationOptions(destination),
  }, true)
}

export async function stopTypingSession(): Promise<void> {
  // Always forward F10, even if the UI has missed a native event.
  if (await cancelTyping()) return // Native done event finalizes progress and the queue.
  if (!state.running) return
  handleTypingDone({ reason: 'cancelled', total: state.typed, repairs: state.repairs })
}

export async function toggleTypingSessionPause(): Promise<void> {
  if (!state.running) return
  const paused = await pauseTyping()
  if (!state.running) return
  update({ paused, message: paused ? 'Paused' : 'Resumed typing' })
}

export function handleTypingCountdown(remainingMs: number): void {
  update({
    countdownMs: remainingMs,
    message: remainingMs > 0 ? `Starting in… ${(remainingMs / 1000).toFixed(1)}s` : 'Typing…',
  })
}

export function handleTypingProgress(progress: TypingProgress): void {
  if (!state.running) return
  if (liveRun && progress.typed !== lastOffset) {
    saveOffset(progress.typed)
    lastOffset = progress.typed
  }
  const repairNote = progress.repairs ? ` · ${progress.repairs} fixes` : ''
  update({
    running: true,
    paused: progress.paused,
    countdownMs: 0,
    typed: progress.typed,
    total: progress.total,
    wordIndex: progress.wordIndex,
    wordTotal: progress.wordTotal,
    currentWord: progress.currentWord,
    repairs: progress.repairs,
    message: `${progress.paused ? 'Paused' : 'Typing'}… ${progress.wordIndex}/${progress.wordTotal} words${repairNote}`,
    error: null,
  })
}

export function handleTypingDone(done: TypingDone): void {
  if (!activeText) return
  const wasLive = liveRun
  liveRun = false
  if (wasLive) {
    if (done.reason === 'completed' || done.total >= state.total) discardRecovery()
    else saveOffset(done.total)
  }
  const label = done.reason === 'completed' ? 'Finished' : done.reason === 'cancelled' ? 'Stopped' : 'Error'
  update({
    running: false,
    paused: false,
    countdownMs: 0,
    typed: done.total,
    wordIndex: done.reason === 'completed' ? state.wordTotal : state.wordIndex,
    repairs: done.repairs,
    message: state.error || `${label}: ${done.reason === 'completed' ? state.wordTotal : state.wordIndex}/${state.wordTotal} words`,
  })
  if (done.reason === 'completed' && activeText) {
    void py('analytics.record', { text: activeText, source: 'live-typing' })
  }
  activeText = ''
  settleWaiters(done.reason)

  // A partial run needs its original draft for review and recovery.
  const delivered = done.reason === 'completed' || done.total >= state.total
  if (delivered && wasLive && state.sourceText === liveDraftSnapshot().replace(/\r\n?/g, '\n').trimEnd() && loadQueuedDraft()) update({ message: 'Queued text is ready in Live.' })
}

export function handleTypingError(message: string): void {
  if (activeText) {
    update({ message, error: message })
    return // Native done carries the final confirmed cursor.
  }
  update({ running: false, paused: false, countdownMs: 0, message: `Engine error: ${message}`, error: message })
  settleWaiters('error')
}

export function handleTypingPauseChange(paused: boolean): void {
  update({ paused, message: paused ? 'Paused' : 'Typing…' })
}
