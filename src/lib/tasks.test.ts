import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tauri-apps/plugin-shell', () => ({ open: vi.fn() }))

vi.mock('@/lib/typing-engine', () => ({ startTyping: vi.fn() }))

import { setDocsGrant } from '@/lib/google-docs'
import { startTyping } from '@/lib/typing-engine'
import { handleTypingDone, selectDestination } from '@/lib/typing-session'
import { open } from '@tauri-apps/plugin-shell'
import { createTask, deleteTask, startTask } from '@/lib/tasks'

describe('createTask', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the typing alias and removes launches and waits', () => {
    const task = createTask('open notepad', {
      steps: [
        { tool: 'launch_app', input: 'notepad' },
        { tool: 'sleep', input: '3' },
        { tool: 'type', input: 'hello' },
      ],
    })
    expect(task?.steps.map((s) => s.tool)).toEqual(['type_text'])
    expect(task?.steps[0].title).toContain('hello')
    if (task) deleteTask(task.id)
  })

  it('adds a write step when the plan types written text without writing it', () => {
    const task = createTask('essay on dogs in notepad', {
      steps: [
        { tool: 'open_app', input: 'notepad' },
        { tool: 'type_text', input: '{{written}}' },
      ],
    })
    expect(task?.steps.map((s) => s.tool)).toEqual(['write', 'type_text'])
    if (task) deleteTask(task.id)
  })

  it('rejects launch shortcuts and navigation for both new and previously saved typing plans', async () => {
    const task = createTask('type hello into this tab', { steps: [
      { tool: 'browse', input: 'https://docs.new' },
      { tool: 'focus_window', input: 'Chrome' },
      { tool: 'press_keys', input: 'ctrl+n' },
      { tool: 'type', input: 'hello' },
    ] })!
    expect(task.steps.map(s => s.tool)).toEqual(['type_text'])
    task.steps.unshift({ ...task.steps[0], tool: 'open_url', input: 'https://docs.new' })
    startTask(task.id)
    await vi.waitFor(() => expect(task.status).toBe('blocked'))
    expect(task.steps[0].status).toBe('skipped')
    expect(open).not.toHaveBeenCalled()
    expect(task.result).toContain('Live')
    deleteTask(task.id)
  })

  it('routes a Docs task to the selected tab and keeps the grant out of task history', async () => {
    setDocsGrant('user', 'grant-for-test')
    selectDestination({ mode: 'docs', choice: { id: 'demo', tab: 't.3', title: 'Draft', label: 'Chapter' } })
    const task = createTask('type hello in Google Docs', { steps: [
      { tool: 'open_url', input: 'https://docs.new' },
      { tool: 'type_text', input: 'hello' },
    ] })!
    try {
      startTask(task.id)
      await vi.waitFor(() => expect(startTyping).toHaveBeenCalledWith('hello', expect.objectContaining({
        document: { kind: 'docs', id: 'demo', tab: 't.3', token: 'grant-for-test' },
        autoRepair: false, mistakesEnabled: false,
      })))
      handleTypingDone({ reason: 'completed', total: 5, repairs: 0 })
      await vi.waitFor(() => expect(task.status).toBe('completed'))
      expect(localStorage.getItem('scribble_tasks_v1')).not.toContain('grant-for-test')
      expect(open).not.toHaveBeenCalled()
    } finally {
      setDocsGrant('')
      selectDestination({ mode: 'standard', hwnd: 0 })
      deleteTask(task.id)
    }
  })

  it('blocks a named destination mismatch before typing', async () => {
    selectDestination({ mode: 'standard', hwnd: 3, pid: 5, title: 'Notes - Notepad' })
    const task = createTask('type hello in Word', { steps: [{ tool: 'type', input: 'hello' }] })!
    startTask(task.id)
    await vi.waitFor(() => expect(task.status).toBe('blocked'))
    expect(task.result).toContain('Word')
    expect(startTyping).not.toHaveBeenCalled()
    selectDestination({ mode: 'standard', hwnd: 0 })
    deleteTask(task.id)
  })

  it('allows explicit open-only tasks', () => {
    const task = createTask('open notepad', { steps: [{ tool: 'launch_app', input: 'notepad' }] })!
    expect(task.steps[0].tool).toBe('open_app')
    deleteTask(task.id)
  })

  it('asks before sending or submitting', () => {
    const task = createTask('email it', { steps: [{ title: 'Send the email', tool: 'press_keys', input: 'ctrl+enter' }] })
    expect(task?.steps[0].sensitive).toBe(true)
    if (task) deleteTask(task.id)
  })
})
