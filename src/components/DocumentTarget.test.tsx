import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { setDocsGrant } from '@/lib/google-docs'
import type { Destination } from '@/lib/typing-session'
import { DocumentTarget } from './DocumentTarget'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@/contexts/auth', () => ({ useAuth: () => ({}) }))

const chosen = vi.fn()
function Panel({ mode }: { mode: 'word' | 'docs' }) {
  const [target, setTarget] = useState<Destination>({ mode })
  if (target.mode !== 'docs' && target.mode !== 'word') return null
  return <DocumentTarget destination={target} running={false} inputStyle=""
    choose={next => { chosen(next); setTarget(next) }} />
}

describe('Live document picker', () => {
  let root: Root
  let host: HTMLDivElement
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    setDocsGrant('')
    host.remove()
    vi.unstubAllGlobals()
  })

  it('lists existing Word windows and pins the selected handle', async () => {
    const windows = [{ hwnd: 10, pid: 3, name: 'First' }, { hwnd: 15, pid: 3, name: 'Second' }]
    vi.mocked(invoke).mockResolvedValueOnce(windows)
    await act(async () => root.render(<Panel mode="word" />))
    expect(invoke).toHaveBeenCalledWith('list_word_windows')
    expect(chosen).not.toHaveBeenCalled()
    const select = host.querySelector('select')!
    await act(async () => {
      select.value = '15'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(chosen).toHaveBeenLastCalledWith({ mode: 'word', window: windows[1] })
  })

  it('selects the linked Docs tab and clears the target immediately on link changes', async () => {
    setDocsGrant('alice', 'fixture')
    vi.mocked(invoke).mockResolvedValueOnce({ title: 'Draft', tabs: [
      { title: 'First', tabId: 't.0', childTabs: [] },
      { title: 'Second', tabId: 't.1', childTabs: [] },
    ] })
    await act(async () => root.render(<Panel mode="docs" />))
    const input = host.querySelector('input')!
    const enter = (text: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await enter('https://docs.google.com/document/d/demo/edit?tab=t.1')
    await act(async () => host.querySelectorAll('button')[1].click())
    expect(invoke).toHaveBeenCalledWith('google_document', { id: 'demo', token: 'fixture' })
    expect(host.querySelector('select')?.value).toBe('t.1')
    expect(chosen).toHaveBeenLastCalledWith({ mode: 'docs', choice: { id: 'demo', tab: 't.1', title: 'Draft', label: 'Second' } })
    await enter('')
    expect(chosen).toHaveBeenLastCalledWith({ mode: 'docs' })
    expect(host.querySelector('select')).toBeNull()
  })
})
