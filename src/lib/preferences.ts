import { useSyncExternalStore } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { inTauri } from '@/lib/ipc'
import { storageGetJson, storageSetJson } from '@/lib/storage'

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent('scribble:toast', { detail: message }))
}
const defaults = { keys: [9, 10, 11], corner: 'off', backgroundPlayer: false }
const saved = storageGetJson('scribble_controls', defaults)
let prefs = Array.isArray(saved?.keys) && saved.keys.length === 3 && typeof saved.corner === 'string' ? saved : defaults
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function useControls() { return useSyncExternalStore(subscribe, () => prefs) }

export function setPlayer(corner: string, backgroundPlayer: boolean) {
  const next = { ...prefs, corner, backgroundPlayer }
  if (!storageSetJson('scribble_controls', next)) return
  prefs = next
  listeners.forEach(fn => fn())
}

export async function applyControls(enabled: boolean, next = prefs) {
  if (inTauri) await invoke('configure_shortcuts', { keys: enabled ? next.keys : [] })
  if (next !== prefs) {
    storageSetJson('scribble_controls', next)
    prefs = next
    listeners.forEach(fn => fn())
  }
}
