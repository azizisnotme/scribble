import { useSyncExternalStore } from 'react'
import { open } from '@tauri-apps/plugin-shell'
import { version } from '../../package.json'
import { versionIsOlder } from '@/lib/version'
import { toast } from '@/lib/preferences'

export const releasePage = 'https://github.com/azizisnotme/scribble/releases/latest'
const endpoint = 'https://api.github.com/repos/azizisnotme/scribble/releases/latest'
const listeners = new Set<() => void>()
let available: string | null = null

export function useAvailableVersion() {
  return useSyncExternalStore(subscribe, () => available)
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Only use release metadata for notification. The native updater is the
// sole install path and still requires a valid signature.
export function newerRelease(data: unknown, installed = version): string | null {
  if (!data || typeof data !== 'object') throw new Error('Missing release information.')
  const release = data as {tag_name?: unknown; draft?: boolean; prerelease?: boolean}
  if (release.draft || release.prerelease) return null
  const match = typeof release.tag_name === 'string' && /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)
  if (!match) throw new Error('Invalid release tag.')
  return versionIsOlder(installed, match[1]) ? match[1] : null
}

export async function checkReleasePage() {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(endpoint, { signal: controller.signal, credentials: 'omit', cache: 'no-store' })
    if (!response.ok) throw new Error('Release lookup failed.')
    available = newerRelease(await response.json())
    listeners.forEach(fn => fn())
    return available
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function openReleasePage(installed = false) {
  const url = installed ? 'https://github.com/azizisnotme/scribble/releases/tag/v' + version : releasePage
  try {
    await open(url)
  } catch {
    toast('Open the download page in your browser at ' + url)
  }
}
