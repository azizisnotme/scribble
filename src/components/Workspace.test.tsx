import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Live } from '@/views/Live'
import { handleTypingDone, handleTypingProgress, selectDestination } from '@/lib/typing-session'
import { setPlayer } from '@/lib/preferences'
import { Dashboard } from '@/views/Dashboard'
import { getUiTheme, initUiTheme } from '@/lib/theme'
import { setLiveDraft } from '@/lib/live-draft'
import { ThemeMenu } from './ThemePicker'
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
  startTyping: vi.fn(), cancelTyping: vi.fn(), pauseTyping: vi.fn(),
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

  it('starts in Studio and restores the chosen palette and accent', async () => {
    initUiTheme()
    expect(getUiTheme()).toBe('studio')
    expect(document.documentElement.dataset.uiTheme).toBe('studio')
    await act(async () => root.render(<ThemeMenu />))
    setupDialog()
    await click('[aria-label="Appearance"]')
    const light = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes('Classic Light'))!
    await act(async () => light.click())
    await click('[aria-label="Mint"]')
    initUiTheme()
    expect(getUiTheme()).toBe('classic_light')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(document.documentElement.style.getPropertyValue('--primary')).toMatch(/^154 /)
    await click('[aria-label="Close appearance"]')
    expect(host.querySelector('dialog')?.open).toBe(false)
    localStorage.clear()
    initUiTheme()
  })

  it('pastes once into a blank workspace without taking paste from a field or overwriting a draft', async () => {
    setLiveDraft('')
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    const editor = host.querySelector('textarea')!
    const paste = (target: Element, value: string) => act(async () => {
      const event = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: { getData: () => value } })
      target.dispatchEvent(event)
    })
    await paste(host.querySelector('#speed-input')!, '150')
    expect(editor.value).toBe('')
    await paste(host, 'First passage')
    expect(editor.value).toBe('First passage')
    expect(document.activeElement).toBe(editor)
    await paste(host, 'Unexpected replacement')
    expect(editor.value).toBe('First passage')
    await click('[aria-label="Draft options"]')
    await click('[aria-label="Clear draft"]')
    expect(editor.value).toBe('')
  })

  it('updates the displayed and saved speed from a one-click preset', async () => {
    selectDestination({mode:'standard', hwnd:0})
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    await click('.control-speed > button')
    await click('[title="500 WPM"]')
    expect(host.querySelector<HTMLInputElement>('#speed-input')!.value).toBe('500')
    expect(host.querySelector('footer')?.textContent).toContain('500 WPM')
    expect(localStorage.getItem('scribble_live_wpm')).toBe('500')
  })

  it('opens the selected recent scribble and respects a hidden library', async () => {
    saveNotes([{id: 'recent', title:'Recently edited', body: 'A sentence', updated: '2026-01-02'}])
    const navigate = vi.fn()
    await act(async () => root.render(<Dashboard onNavigate={navigate} onSendToLive={vi.fn()} hidden={['scribbles']} />))
    expect(host.textContent).not.toContain('Recently edited')
    await act(async () => root.render(<Dashboard onNavigate={navigate} onSendToLive={vi.fn()} />))
    await click('button[title="Recently edited"]')
    expect(navigate).toHaveBeenCalledWith('scribbles')
    await act(async () => root.render(<Scribbles onSendToLive={vi.fn()} />))
    expect(host.querySelector('textarea')?.value).toBe('A sentence')
  })

  it('keeps the destination while changing focus mode and remembers editor size', async () => {
    selectDestination({ mode: 'standard', hwnd: 0 })
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    await click('[aria-label="Draft options"]')
    await click('[aria-label="Increase text size"]')
    expect(host.querySelector('textarea')?.style.fontSize).toBe('18px')
    expect(localStorage.getItem('scribble_editor_size')).toBe('18')
    await click('[title="Hide settings to focus on writing"]')
    expect(host.querySelector('.live-options')?.classList.contains('hidden')).toBe(true)
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'})) })
    expect(host.querySelector('.live-options')?.classList.contains('hidden')).toBe(false)
    expect(host.querySelector('.control-target > button')?.getAttribute('title')).toContain('Focused window after countdown')
  })

  it('uses the first Escape for the open panel before exiting Focus mode', async () => {
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    const escape = () => act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    })
    await click('[aria-label="Focus mode"]')
    expect(document.activeElement).toBe(host.querySelector('textarea'))
    await click('[aria-label="Draft options"]')
    const button = host.querySelector('[aria-label="Draft options"]')!
    expect(button.getAttribute('aria-expanded')).toBe('true')
    await escape()
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector('.is-focused')).not.toBeNull()
    await escape()
    expect(host.querySelector('.is-focused')).toBeNull()
  })

  it('closes other controls when moving between panels and restores focus after a countdown choice', async () => {
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    const visible = () => host.querySelectorAll('.control-panel:not([hidden])')
    expect(visible()).toHaveLength(0)
    await click('.control-target > button')
    expect(visible()).toHaveLength(1)
    const trigger = host.querySelector<HTMLButtonElement>('.control-delay > button')!
    await act(async () => trigger.focus())
    await click('.control-delay > button')
    expect(visible()).toHaveLength(1)
    const five = Array.from(host.querySelectorAll<HTMLButtonElement>('.delay-grid button')).find(b => b.textContent === '5s')!
    await act(async () => { five.focus(); five.click() })
    expect(trigger.textContent).toContain('5s')
    expect(document.activeElement).toBe(trigger)
    expect(visible()).toHaveLength(0)
    expect(localStorage.getItem('scribble_live_delay_ms')).toBe('5000')
    await click('.control-speed > button')
    await act(async () => {
      host.querySelector('textarea')!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    })
    expect(visible()).toHaveLength(0)
  })

  it('leaves background player display optional when standard mode has it enabled', async () => {
    selectDestination({mode:'standard', hwnd:0})
    setPlayer('top-left', false)
    await act(async () => root.render(<Live onStatus={vi.fn()} />))
    await click('.control-options > button')
    const player = () => host.querySelector<HTMLInputElement>('.live-options .player-switch')!
    expect(player().checked).toBe(true)
    await act(async () => selectDestination({ mode:'background' }))
    expect(player().checked).toBe(false)
    await act(async () => player().click())
    expect(player().checked).toBe(true)
    expect(JSON.parse(localStorage.getItem('scribble_controls')!)).toMatchObject({corner:'top-left', backgroundPlayer:true})
    await act(async () => { setPlayer('off', false); selectDestination({mode:'standard', hwnd:0}) })
  })

  it('replaces the settings bar with progress and pause and stop buttons during a run', async () => {
    selectDestination({ mode: 'standard', hwnd: 0 })
    setLiveDraft('one two!')
    const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
    try {
      await act(async () => root.render(<Live onStatus={vi.fn()} />))
      await click('.start-run')
      await act(async () => handleTypingProgress({
        total: 8, typed: 4, wordIndex: 1, wordTotal: 2, currentWord: 'two!', repairs: 0, paused: false,
      }))
      const bar = host.querySelector('footer')!
      expect(bar.querySelector('.live-options.hidden')).not.toBeNull()
      expect(bar.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('50')
      expect(bar.textContent).toContain('two!')
      const runButton = (label: string) => Array.from(bar.querySelectorAll('button')).find(b => b.textContent?.includes(label))!
      vi.mocked(pauseTyping).mockResolvedValueOnce(true)
      await act(async () => runButton('Pause').click())
      expect(runButton('Resume')).toBeDefined()
      expect(pauseTyping).toHaveBeenCalledOnce()
      await act(async () => runButton('Stop').click())
      expect(cancelTyping).toHaveBeenCalledOnce()
    } finally {
      await act(async () => {
        handleTypingDone({ reason: 'cancelled', total: 4, repairs: 0 })
        setLiveDraft('')
      })
      if (scroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scroll)
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    }
    expect(host.querySelector('.live-options.hidden')).toBeNull()
    expect(host.querySelector('.start-run')).not.toBeNull()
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
