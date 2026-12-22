import { useSyncExternalStore } from 'react'
import { storageGetJson, storageGetString, storageRemove, storageSetJson, storageSetString } from '@/lib/storage'
import { clampWpm, KEY_LIVE_DELAY_MS, KEY_LIVE_WPM, loadSavedDelayMs, loadSavedWpm } from '@/lib/live-speed'

const DRAFT = 'scribble_live_draft'
const QUEUE = 'scribble_live_queue'
const HISTORY = 'scribble_draft_history'
const LEGACY = 'scribble_live_buffer_from_ai'
const RECOVERY = 'scribble_recovery'
const OFFSET = 'scribble_recovery_offset'
const listeners = new Set<() => void>()
export interface Entry { text: string; wpm: number; delay: number; time: number }
function entry(text: string): Entry {
  return { text, wpm: loadSavedWpm(), delay: loadSavedDelayMs(), time: Date.now() }
}
function readEntries(key: string): Entry[] {
  const saved = storageGetJson<Entry[]>(key, [])
  return Array.isArray(saved) ? saved.filter(item => typeof item?.text === 'string' &&
    Number.isFinite(item.wpm) && Number.isFinite(item.delay) && Number.isFinite(item.time)) : []
}

let draft = storageGetString(DRAFT)
let queue = readEntries(QUEUE)
let history = readEntries(HISTORY)
let revision = 0
let lastEdit = 0
function notify() { listeners.forEach(listener => listener()) }
export function liveDraftSnapshot() { return draft }
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useLiveDraft() { return useSyncExternalStore(subscribe, liveDraftSnapshot) }
export function useQueue() { return useSyncExternalStore(subscribe, () => queue) }
export function useHistory() { return useSyncExternalStore(subscribe, () => history) }
export function useDraftRevision() { return useSyncExternalStore(subscribe, () => revision) }

export function refreshLiveDraft() {
  draft = storageGetString(DRAFT)
  queue = readEntries(QUEUE)
  history = readEntries(HISTORY)
  revision++
  notify()
}

export function rememberDraft() {
  if (!draft.trim() || history[0]?.text === draft) return
  const updated = [entry(draft), ...history.filter(item => item.text !== draft)].slice(0, 12)
  if (storageSetJson(HISTORY, updated)) history = updated
  notify()
}
export function clearHistory() {
  history = []
  storageRemove(HISTORY)
  notify()
}

export function setLiveDraft(text: string, editing = false) {
  if (text === draft) return
  if (!editing || !text || Date.now() - lastEdit > 15000 || Math.abs(text.length - draft.length) > 40) rememberDraft()
  lastEdit = Date.now()
  draft = text
  if (text) storageSetString(DRAFT, text)
  else storageRemove(DRAFT)
  notify()
}

function updateQueue(next: Entry[]) {
  if (!storageSetJson(QUEUE, next)) return false
  queue = next
  notify()
  return true
}
export function queueLiveDraft(text: string) {
  if (!text.trim()) return false
  return updateQueue([...queue, entry(text)])
}
export function moveQueued(index: number, delta: -1 | 1) {
  const next = [...queue]
  const target = index + delta
  if (!next[index] || !next[target]) return false
  const item = next[index]
  next[index] = next[target]
  next[target] = item
  return updateQueue(next)
}

export function removeQueued(index: number) {
  return updateQueue(queue.filter((_, i) => i !== index))
}
export function editQueued(index: number, settings: Partial<Pick<Entry, 'wpm' | 'delay'>>) {
  updateQueue(queue.map((item, i) => i === index ? { ...item, ...settings } : item))
}
export function restoreEntry(item: Entry) {
  rememberDraft()
  storageSetString(KEY_LIVE_WPM, String(clampWpm(item.wpm)))
  storageSetString(KEY_LIVE_DELAY_MS, String(Math.min(30000, Math.max(0, item.delay))))
  revision++
  setLiveDraft(item.text)
  notify()
}
export function loadQueuedDraft(index = 0) {
  const next = queue[index]
  if (!next) return false
  restoreEntry(next)
  if (storageGetString(DRAFT) !== next.text) return false
  return removeQueued(index)
}
export function migrateLegacyDraft() {
  const text = storageGetString(LEGACY)
  if (text && queueLiveDraft(text)) storageRemove(LEGACY)
}

export function beginCheckpoint(text: string) {
  storageRemove(OFFSET)
  storageRemove(RECOVERY)
  storageSetString(RECOVERY, text)
}
export function saveOffset(typed: number) {
  storageSetString(OFFSET, String(typed))
}
export function readRecovery() {
  const source = storageGetString(RECOVERY)
  const typed = Number(storageGetString(OFFSET))
  if (!source || !Number.isSafeInteger(typed) || typed < 0) return null
  const remaining = Array.from(source).slice(typed).join('')
  return remaining ? { remaining, typed } : null
}
export function discardRecovery() {
  storageRemove(OFFSET)
  storageRemove(RECOVERY)
}
