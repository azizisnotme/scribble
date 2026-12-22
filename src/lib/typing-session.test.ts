import { describe, expect, it, vi } from 'vitest'
import { liveDraftSnapshot, setLiveDraft } from '@/lib/live-draft'
import { pushTextToLiveBuffer } from '@/lib/live-buffer-bridge'
import { startTyping } from '@/lib/typing-engine'
import {
  handleTypingDone,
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
