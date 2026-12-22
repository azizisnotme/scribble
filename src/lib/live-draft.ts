import { useSyncExternalStore } from 'react'
import { storageGetString, storageRemove, storageSetString } from '@/lib/storage'

const DRAFT = 'scribble_live_draft'
const QUEUE = 'scribble_live_buffer_from_ai'
const listeners = new Set<() => void>()

// Keep F9 and the editor in sync even if local storage is full.
let draft = storageGetString(DRAFT)
let queued = storageGetString(QUEUE)

export function liveDraftSnapshot() {
  return draft
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLiveDraft() {
  return useSyncExternalStore(subscribe, liveDraftSnapshot)
}

export function useHasQueuedDraft() {
  return useSyncExternalStore(subscribe, () => Boolean(queued))
}

export function refreshLiveDraft() {
  draft = storageGetString(DRAFT)
  queued = storageGetString(QUEUE)
  listeners.forEach(listener => listener())
}

export function setLiveDraft(text: string) {
  draft = text
  if (text) storageSetString(DRAFT, text)
  else storageRemove(DRAFT)
  listeners.forEach(listener => listener())
}

export function queueLiveDraft(text: string) {
  queued = text
  storageSetString(QUEUE, text)
  listeners.forEach(listener => listener())
}

export function loadQueuedDraft() {
  if (!queued.trim()) return false
  const next = queued
  queued = ''
  storageRemove(QUEUE)
  setLiveDraft(next)
  return true
}
