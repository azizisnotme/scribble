import { describe, expect, it, vi } from 'vitest'
import type { AppPolicy } from '@/lib/app-policy'
import { liveDraftSnapshot, setLiveDraft, readRecovery, queueLiveDraft, loadQueuedDraft, moveQueued, editQueued, discardRecovery } from '@/lib/live-draft'
import { pushTextToLiveBuffer } from '@/lib/live-buffer-bridge'
import { startTyping } from '@/lib/typing-engine'
import {
  handleTypingDone,
  selectDestination,
  startSavedTypingSession,
  stopTypingSession,
  typingSessionSnapshot,
} from '@/lib/typing-session'

vi.mock('@/lib/typing-engine', () => ({
  startTyping: vi.fn(),
  cancelTyping: vi.fn(async () => true),
}))
vi.mock('@/lib/ipc', () => ({ py: vi.fn() }))

describe('Live drafts and global hotkeys', () => {
  it('starts with the latest edit and counts Unicode like Rust', async () => {
    setLiveDraft('old')
    setLiveDraft('a🦀')
    await startSavedTypingSession()
    expect(startTyping).toHaveBeenCalledWith('a🦀', expect.anything())
    expect(typingSessionSnapshot().total).toBe(2)
    handleTypingDone({ reason: 'completed', total: 2, repairs: 0 })
    setLiveDraft('')
    await expect(startSavedTypingSession()).rejects.toThrow('Paste source text')
  })

  it('requires a compatible editor and uses it for F9 without a keyboard fallback', async () => {
    setLiveDraft('write here')
    selectDestination({ mode: 'background' })
    await expect(startSavedTypingSession()).rejects.toThrow('Choose a compatible')
    expect(startTyping).not.toHaveBeenCalled()
    const field = { window: 12, field: 34, pid: 56 }
    selectDestination({ mode: 'background', field })
    await startSavedTypingSession()
    expect(startTyping).toHaveBeenCalledWith('write here', expect.objectContaining({
      background: field, autoRepair: false, mistakesEnabled: false,
    }))
    handleTypingDone({ reason: 'completed', total: 10, repairs: 0 })
    selectDestination({ mode: 'standard', hwnd: 0 })
  })

  it('applies shared workspace limits and rejects a second run', async () => {
    setLiveDraft('hello')
    const policy = { liveOn: true, typingOn: true, maxChars: 4, maxWpm: 120, defaultWpm: 230, defaultCountdownSec: 4 } as AppPolicy
    await expect(startSavedTypingSession(policy)).rejects.toThrow('4 characters')
    policy.maxChars = 5
    await startSavedTypingSession(policy)
    await expect(startSavedTypingSession(policy)).rejects.toThrow('already running')
    expect(startTyping).toHaveBeenCalledTimes(1)
    expect(startTyping).toHaveBeenCalledWith('hello', expect.objectContaining({ wpm: 120, startDelayMs: 4000 }))
    handleTypingDone({ reason: 'completed', total: 5, repairs: 0 })
    expect(readRecovery()).toBeNull()
  })

  it('uses final native progress for recovery even between words', async () => {
    setLiveDraft('🦀hello')
    await startSavedTypingSession()
    handleTypingDone({ reason: 'cancelled', total: 3, repairs: 0 })
    expect(readRecovery()).toEqual({ typed: 3, remaining: 'llo' })
    discardRecovery()
  })

  it('moves queue entries together with their speed and rejects invalid moves', async () => {
    queueLiveDraft('one')
    queueLiveDraft('two')
    editQueued(1, { wpm: 305 })
    expect(moveQueued(0, -1)).toBe(false)
    expect(moveQueued(1, 1)).toBe(false)
    expect(moveQueued(1, -1)).toBe(true)
    expect(loadQueuedDraft()).toBe(true)
    expect(liveDraftSnapshot()).toBe('two')
    await startSavedTypingSession()
    expect(startTyping).toHaveBeenCalledWith('two', expect.objectContaining({ wpm: 305 }))
    handleTypingDone({ reason: 'completed', total: 3, repairs: 0 })
    expect(liveDraftSnapshot()).toBe('one')
  })

  it('stages multiple drafts in order with individual timing', async () => {
    queueLiveDraft('first')
    queueLiveDraft('second')
    editQueued(1, { wpm: 77, delay: 5000 })
    expect(loadQueuedDraft()).toBe(true)
    expect(liveDraftSnapshot()).toBe('first')
    expect(loadQueuedDraft()).toBe(true)
    await startSavedTypingSession()
    expect(startTyping).toHaveBeenCalledWith('second', expect.objectContaining({ wpm: 77, startDelayMs: 5000 }))
    handleTypingDone({ reason: 'completed', total: 6, repairs: 0 })
    expect(loadQueuedDraft()).toBe(false)
  })

  it.each(['cancelled', 'error'] as const)('keeps the interrupted draft ahead of the queue after %s', async reason => {
    setLiveDraft('important')
    await startSavedTypingSession()
    queueLiveDraft('next')
    handleTypingDone({ reason, total: 2, repairs: 0 })
    expect(liveDraftSnapshot()).toBe('important')
    expect(readRecovery()?.remaining).toBe('portant')
    expect(loadQueuedDraft()).toBe(true)
    expect(liveDraftSnapshot()).toBe('next')
    discardRecovery()
  })

  it.each(['completed', 'cancelled', 'error'] as const)('loads pending text after %s', async reason => {
    pushTextToLiveBuffer('first')
    await startSavedTypingSession()
    pushTextToLiveBuffer('next\r\nline')
    if (reason === 'cancelled') await stopTypingSession()
    expect(typingSessionSnapshot().running).toBe(true)
    expect(liveDraftSnapshot()).toBe('first')
    handleTypingDone({ reason, total: 5, repairs: 0 })
    expect(liveDraftSnapshot()).toBe('next\nline')
    expect(localStorage.getItem('scribble_live_draft')).toBe('next\nline')
    expect(localStorage.getItem('scribble_live_buffer_from_ai')).toBeNull()
  })
})
