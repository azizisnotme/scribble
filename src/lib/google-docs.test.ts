import { describe, expect, it } from 'vitest'
import { parseDocsLink, tabChoices, setDocsGrant, syncDocsOwner, docsToken } from './google-docs'
import { destinationOptions } from './typing-session'

describe('document targeting', () => {
  it('reads tab links without keeping sharing parameters', () => {
    expect(parseDocsLink('https://docs.google.com/document/u/0/d/a_B-2/edit?usp=sharing&tab=t.2')).toEqual({ id: 'a_B-2', tab: 't.2' })
    expect(parseDocsLink('https://docs.google.com/document/d/abc/edit#tab=t.9')).toEqual({ id: 'abc', tab: 't.9' })
  })
  it.each(['https://docs.new', 'https://docs.google.com.evil.example/document/d/abc/edit',
    'http://docs.google.com/document/d/abc/edit', 'https://docs.google.com/document/d/abc/copy',
    'https://docs.google.com/spreadsheets/d/a/edit'])('rejects %s', link => {
    expect(() => parseDocsLink(link)).toThrow()
  })
  it('requires exact choices, including for nested tabs with repeated titles', () => {
    const choices = tabChoices('abc', { title: 'Notes', tabs: [
      { title: 'Page', tabId: 'a', childTabs: [{ title: 'Page', tabId: 'b', childTabs: [] }] },
    ] })
    expect(choices[1].label).toEqual('Page / Page')
    const selection = { mode: 'docs' as const, choice: choices[1] }
    expect(() => destinationOptions(selection)).toThrow('Connect')
    setDocsGrant('alice', 'test-grant')
    expect(destinationOptions(selection)).toEqual({
      document: { kind: 'docs', id: 'abc', tab: 'b', token: 'test-grant' },
      autoRepair: false, mistakesEnabled: false,
    })
    syncDocsOwner('alice')
    expect(docsToken()).toBe('test-grant')
    syncDocsOwner('bob')
    expect(() => destinationOptions(selection)).toThrow('Connect')
    expect(() => destinationOptions({ mode: 'docs' })).toThrow('Choose')
  })
  it('cannot fall back to focused typing for a missing Word window', () => {
    expect(() => destinationOptions({ mode: 'word' })).toThrow('Choose')
    const window = { name: 'Notes.docx', hwnd: 42, pid: 67 }
    expect(destinationOptions({ mode: 'word', window })).toEqual({
      document: { kind: 'word', ...window }, autoRepair: false, mistakesEnabled: false,
    })
  })
})
