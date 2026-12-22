import { ArrowUpRight, Bell, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { version } from '../../package.json'
import { openReleasePage, useAvailableVersion } from '@/lib/release-info'
import { storageGetString, storageSetString } from '@/lib/storage'
import { useTypingRunning } from '@/lib/typing-session'
import { inTauri } from '@/lib/ipc'

const seenKey = 'scribble_release_seen'

export function ReleaseNotice() {
  const running = useTypingRunning()
  const latest = useAvailableVersion()
  const [seen, setSeen] = useState(() => storageGetString(seenKey))
  const [later, setLater] = useState('')
  if (!inTauri || running || (latest ? later === latest : seen === version)) return null
  return <section role="status" className="mx-4 mt-3 flex shrink-0 items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3">
    {latest ? <Bell className="size-5 shrink-0 text-primary" /> : <Sparkles className="size-5 shrink-0 text-primary" />}
    <div className="min-w-0 flex-1">
      <h2 className="text-sm font-semibold">{latest ? 'Scribble v' + latest + ' is available' : 'Welcome to Scribble v' + version}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{latest
        ? 'You have v' + version + '. Download the Windows installer from GitHub to update manually.'
        : 'Press Ctrl K to find pages and notes. Try Focus mode and the new mini-player in Live.'}</p>
    </div>
    <button className="flex shrink-0 items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
      onClick={() => void openReleasePage(!latest)}>{latest ? 'Get update' : 'Release notes'} <ArrowUpRight className="size-4" /></button>
    <button className="rounded p-1.5 hover:bg-secondary" aria-label={latest ? 'Remind me next launch' : 'Dismiss release notes'} onClick={() => {
      if (latest) setLater(latest)
      setSeen(version)
      storageSetString(seenKey, version)
    }}><X className="size-4" /></button>
  </section>
}
