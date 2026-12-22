import { useSyncExternalStore } from 'react'

export interface DocsTab { tabId: string; title: string; childTabs: DocsTab[] }
export interface DocsFile { title: string; tabs: DocsTab[] }
export interface DocsChoice { id: string; tab: string; title: string; label: string }

export function parseDocsLink(raw: string) {
  let url: URL
  try { url = new URL(raw.trim()) } catch { throw new Error('Paste the link from the Google Docs address bar.') }
  const match = url.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/edit|\/view|\/preview)?\/?$/)
  if (url.origin !== 'https://docs.google.com' || url.username || url.password || !match || match[1] === 'e') {
    throw new Error('Use an existing Google Docs editing link.')
  }
  return { id: match[1], tab: url.searchParams.get('tab') || new URLSearchParams(url.hash.slice(1)).get('tab') }
}

export function tabChoices(id: string, file: DocsFile) {
  const choices: DocsChoice[] = []
  function collect(tabs: DocsTab[], prefix: string) {
    for (const item of tabs) {
      const label = prefix + item.title
      choices.push({ id, tab: item.tabId, title: file.title, label })
      collect(item.childTabs, label + ' / ')
    }
  }
  collect(file.tabs, '')
  return choices
}

// A Docs grant lives only in this signed-in desktop session.
let grant: { owner: string; token: string } | null = null
const listeners = new Set<() => void>()
export function setDocsGrant(owner: string, token?: string | null) {
  grant = token ? { owner, token } : null
  listeners.forEach(listener => listener())
}
export function syncDocsOwner(owner?: string) {
  if (grant && grant.owner !== owner) setDocsGrant('')
}
export function docsToken() {
  if (!grant) throw new Error('Connect Google Docs in Live first.')
  return grant.token
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useDocsConnected() {
  return useSyncExternalStore(subscribe, () => Boolean(grant))
}
