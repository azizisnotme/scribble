import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Live } from '@/views/Live'
import { selectDestination } from '@/lib/typing-session'
import { setPlayer } from '@/lib/preferences'
import { Header } from './Header'
import { Scribbles } from '@/views/Scribbles'
import { Templates } from '@/views/Templates'
import { CountdownHud } from './CountdownHud'
import { saveNotes, selectNote } from '@/lib/notes'
import { cancelTyping, pauseTyping } from '@/lib/typing-engine'

vi.mock('@/contexts/auth', () => ({ useAuth: () => ({ isAdmin: false }) }))
const events = vi.hoisted(() => new Map<string, (event: { payload: unknown }) => void>())
vi.mock('@tauri-apps/api/event', () => ({
  listen: async (key: string, handler: (event: { payload: unknown }) => void) => {
    events.set(key, handler)
    return () => events.delete(key)
  },
}))
vi.mock('@/lib/typing-engine', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/typing-engine')>(),
  cancelTyping: vi.fn(), pauseTyping: vi.fn(),
}))

describe('workspace navigation and controls', () => {
  let root: Root
  let host: HTMLDivElement
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    localStorage.clear()
    selectNote(null)
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    localStorage.clear()
    events.clear()
    vi.unstubAllGlobals()
  })
  // jsdom exposes the dialog element but leaves its native methods undefined.
  function setupDialog() {
    const dialog = host.querySelector('dialog')!
    dialog.showModal ??= () => { dialog.open = true }
    dialog.close ??= () => {
      dialog.open = false
      dialog.dispatchEvent(new Event('close'))
    }
  }
  const click = async (selector: string) => act(async () => host.querySelector<HTMLButtonElement>(selector)!.click())
  const search = async (text: string) => act(async () => {
    const input = host.querySelector<HTMLInputElement>('[role=combobox]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  it('searches note contents and opens the precise match with Enter', async () => {
    saveNotes(['alpha', 'beta'].map(id => ({ id, title: id, body: 'body of ' + id, updated: '2026-01-01' })))
    const navigate = vi.fn()
    await act(async () => root.render(<><Header title="Library" onNavigate={navigate} hidden={[]} isAdmin={false} />
      <Scribbles onSendToLive={vi.fn()} /></>))
    setupDialog()
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })) })
    await search('body of beta')
    expect(host.querySelectorAll('[role=option]')).toHaveLength(1)
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    await act(async () => { host.querySelector('[role=combobox]')!.dispatchEvent(enter) })
    expect(enter.defaultPrevented).toBe(true)
    expect(navigate).toHaveBeenCalledWith('scribbles')
    expect(host.querySelector('dialog')?.open).toBe(false)
    expect(host.querySelector('textarea')?.value).toBe('body of beta')
  })

  it('keeps hidden pages and their content out of search', async () => {
    saveNotes([{ id: 'n1', title: 'Private draft', body: 'sample', updated: '' }])
    await act(async () => root.render(<Header title="Home" onNavigate={vi.fn()} hidden={['live','scribbles']} isAdmin={false} />))
    setupDialog()
    await click('[aria-label="Search pages and scribbles"]')
    const results = host.querySelector('[role=listbox]')!.textContent
    expect(results).toContain('Dashboard')
    expect(results).not.toMatch(/Admin|Live typing|Private draft|My Scribbles/)
  })

  it('allows template deletion to be undone and respects an empty library', async () => {
    localStorage.setItem('scribble_templates_v1', JSON.stringify([{id:'a',title:'Welcome',body:'Hi'}]))
    await act(async () => root.render(<Templates onSendToLive={vi.fn()} />))
    await click('[aria-label="Delete template"]')
    expect(host.querySelectorAll('textarea')).toHaveLength(0)
    const undo = Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Undo delete')!
    await act(async () => undo.click())
    expect(host.querySelector('textarea')?.value).toBe('Hi')
  })

  it('keeps the destination while changing focus mode and remembers editor size', async () => {
    selectDestination({ mode: 'standard', hwnd: 0 })
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    await click('[aria-label="Increase text size"]')
    expect(host.querySelector('textarea')?.style.fontSize).toBe('18px')
    expect(localStorage.getItem('scribble_editor_size')).toBe('18')
    await click('[title="Hide settings to focus on writing"]')
    expect(host.querySelector('.live-options')?.classList.contains('hidden')).toBe(true)
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'})) })
    expect(host.querySelector('.live-options')?.classList.contains('hidden')).toBe(false)
    expect(host.querySelector('footer')?.textContent).toContain('Focused window after countdown')
  })

  it('leaves background player display optional when standard mode has it enabled', async () => {
    selectDestination({mode:'standard', hwnd:0})
    setPlayer('top-left', false)
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    const player = () => host.querySelector<HTMLInputElement>('.live-options > label input')!
    expect(player().checked).toBe(true)
    await act(async () => selectDestination({ mode:'background' }))
    expect(player().checked).toBe(false)
    await act(async () => player().click())
    expect(player().checked).toBe(true)
    expect(JSON.parse(localStorage.getItem('scribble_controls')!)).toMatchObject({corner:'top-left', backgroundPlayer:true})
    await act(async () => { setPlayer('off', false); selectDestination({mode:'standard', hwnd:0}) })
  })

  it('uses character progress for a long word and forwards mini-player controls', async () => {
    const emit = (event: string, payload: unknown) => act(async () => events.get('typing://' + event)!({payload}))
    await act(async () => root.render(<CountdownHud />))
    await emit('countdown', {remaining_ms: 1800})
    expect(host.textContent).toContain('2s')
    await emit('progress', {typed: 2, total: 8, word_index: 1, word_total: 1, paused: false})
    expect(host.textContent).toContain('25%')
    await click('button')
    expect(pauseTyping).toHaveBeenCalledOnce()
    await emit('pause', true)
    expect(host.textContent).toContain('Resume')
    await click('button:last-child')
    expect(cancelTyping).toHaveBeenCalledOnce()
    await emit('done', {})
    expect(host.textContent).toBe('')
  })
})
