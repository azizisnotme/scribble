import { ArrowUpRight, Bell, Sparkles, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { version } from '../../package.json'
import { openReleasePage, useAvailableVersion } from '@/lib/release-info'
import { storageGetString, storageSetString } from '@/lib/storage'
import { useTypingRunning } from '@/lib/typing-session'
import { inTauri } from '@/lib/ipc'

const seenKey = 'scribble_release_seen'

export function ReleaseNotice() {
  const notes = useRef<HTMLDialogElement>(null)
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
        : 'Use the bar below your draft to choose a destination, speed and countdown.'}</p>
    </div>
    <button className="flex shrink-0 items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
      onClick={() => latest ? void openReleasePage() : notes.current?.showModal()}>{latest ? <>Get update <ArrowUpRight className="size-4" /></> : 'What’s new'}</button>
    <dialog ref={notes} aria-label="What’s new" className="m-auto w-[min(450px,90vw)] rounded-2xl border border-border bg-card p-6 text-foreground backdrop:bg-black/50">
      <h2 className="font-display text-xl">New in Scribble v{version}</h2>
      <ul className="my-4 list-disc space-y-3 pl-4 text-sm text-muted-foreground marker:text-primary">
        <li>Open Appearance in the header to try Studio or change your accent color.</li>
        <li>Live now has a full-width editor. Click a setting below your draft to change it.</li>
        <li>Open Draft options for text size and editing actions. Focus mode hides navigation until you press Esc.</li>
        <li>New animated controls respect your system’s reduced motion preference.</li>
      </ul>
      <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => notes.current?.close()}>Close</button>
    </dialog>
    <button className="rounded p-1.5 hover:bg-secondary" aria-label={latest ? 'Remind me next launch' : 'Dismiss release notes'} onClick={() => {
      if (latest) setLater(latest)
      setSeen(version)
      storageSetString(seenKey, version)
    }}><X className="size-4" /></button>
  </section>
}
