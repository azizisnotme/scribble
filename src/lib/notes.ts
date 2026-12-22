import { useSyncExternalStore } from 'react'
import { storageGetJson, storageSetJson } from '@/lib/storage'

const NOTES_KEY = 'scribble_scribbles_v1'

export interface Note {
  id: string
  title: string
  body: string
  updated: string
}

export function loadNotes(): Note[] {
  const notes = storageGetJson<Note[]>(NOTES_KEY, [])
  return Array.isArray(notes) ? notes.filter(n => typeof n?.id === 'string' && typeof n.title === 'string' && typeof n.body === 'string') : []
}

export function saveNotes(notes: Note[]) {
  return storageSetJson(NOTES_KEY, notes)
}

let current: string | null = null
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function selectNote(id: string | null) {
  current = id
  listeners.forEach(listener => listener())
}
export function useSelectedNote() {
  return useSyncExternalStore(subscribe, () => current)
}
