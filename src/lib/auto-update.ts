/**
 * GitHub Releases updates. A newer signed build installs itself.
 * The release must be public at github.com/azizisnotme/scribble.
 */
import { typingSessionSnapshot, waitForTypingSession } from '@/lib/typing-session'
import { checkReleasePage } from '@/lib/release-info'
import { inTauri } from '@/lib/ipc'

export type UpdatePromptResult = 'no_update' | 'installing' | 'unavailable' | 'manual'

export const UPDATE_EVENT = 'scribble:update'

function report(label: string | null) {
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: label }))
}

async function installUpdate(update: import('@tauri-apps/plugin-updater').Update): Promise<'installing'> {
  let downloaded = 0
  let total = 0
  report(`Downloading Scribble ${update.version}`)
  await update.downloadAndInstall(
    (event) => {
      if (event.event === 'Started') {
        total = event.data.contentLength ?? 0
        report(`Downloading Scribble ${update.version}`)
      } else if (event.event === 'Progress') {
        downloaded += event.data.chunkLength
        if (total > 0) {
          const pct = Math.min(100, Math.round((downloaded / total) * 100))
          report(`Downloading Scribble ${update.version} · ${pct}%`)
        }
      } else if (event.event === 'Finished') {
        report('Installing Scribble…')
      }
    },
    { timeout: 30 * 60 * 1000 },
  )
  report('Restarting Scribble…')
  const { relaunch } = await import('@tauri-apps/plugin-process')
  await relaunch()
  return 'installing'
}

/** Install a newer GitHub release immediately. Missing releases and offline checks do not block the app. */
let pending: Promise<UpdatePromptResult> | undefined
export function installAvailableUpdate(): Promise<UpdatePromptResult> {
  pending ??= performUpdate().finally(() => { pending = undefined })
  return pending
}

async function performUpdate(): Promise<UpdatePromptResult> {
  if (!inTauri) return 'unavailable'
  const manualCheck = async (): Promise<UpdatePromptResult> => {
    try { return await checkReleasePage() ? 'manual' : 'no_update' }
    catch { return 'unavailable' }
  }
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check({ timeout: 30000 })
    if (!update) return manualCheck()
    while (typingSessionSnapshot().running) await waitForTypingSession()
    return await installUpdate(update)
  } catch {
    report(null)
    return manualCheck()
  }
}

/** Keep long-running sessions informed without interrupting a typing run. */
export function scheduleStartupUpdateProbe(delayMs = 2500): () => void {
  if (!inTauri) return () => {}
  const probe = () => { void installAvailableUpdate().catch(() => report(null)) }
  const id = window.setTimeout(probe, delayMs)
  const timer = window.setInterval(probe, 4 * 60 * 60 * 1000)
  return () => {
    window.clearTimeout(id)
    window.clearInterval(timer)
  }
}
