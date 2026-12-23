import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ArrowUp, ArrowDown, FileUp, History, ListPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearHistory, discardRecovery, editQueued, liveDraftSnapshot, loadQueuedDraft, queueLiveDraft, readRecovery, moveQueued, removeQueued, restoreEntry, setLiveDraft, useHistory, useQueue } from '@/lib/live-draft'
import { LIVE_DELAY_PRESETS, clampWpm } from '@/lib/live-speed'
import { toast } from '@/lib/preferences'
import { typingSessionSnapshot } from '@/lib/typing-session'

export function DraftTools({ running, importButton }: { running: boolean; importButton?: RefObject<HTMLButtonElement | null> }) {
  const queue = useQueue()
  const history = useHistory()
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<'Queue' | 'History'>('Queue')
  const [busy, setBusy] = useState(false)
  const queueImport = useRef(false)
  const entries = tab === 'Queue' ? queue : history
  async function read(files: File[]) {
    setBusy(true)
    const original = liveDraftSnapshot()
    try {
      const { importDocument } = await import('@/lib/documents')
      for (const file of files) {
        const text = await importDocument(file)
        if (queueImport.current || typingSessionSnapshot().running || liveDraftSnapshot() !== original || files.length > 1) {
          if (!queueLiveDraft(text)) throw new Error('Unable to save to the queue. Check available storage.')
        } else setLiveDraft(text)
      }
      toast(files.length > 1 ? 'Documents added to the queue.' : 'Document imported.')
    } catch (e) { toast(e instanceof Error ? e.message : 'Import failed. Try saving as plain text.') }
    finally { setBusy(false) }
  }
  return <>
    <input ref={picker} aria-label="Import documents" hidden type="file" multiple accept=".txt,.pdf,.docx" onChange={e => {
      const files = Array.from(e.target.files ?? [])
      if (files.length) void read(files)
      e.target.value = ''
    }} />
    <Button ref={importButton} size="sm" variant="ghost" disabled={busy} title="Import TXT, DOCX or PDF. Multiple files join the queue." aria-label="Import documents" onClick={() => { queueImport.current = false; picker.current?.click() }}>
      <FileUp /> <span className="tool-label">{busy ? 'Reading…' : 'Import'}</span>
    </Button>
    <Button size="sm" variant="ghost" onClick={() => { setTab('Queue'); dialog.current?.showModal() }}>
      <ListPlus /> Queue {queue.length || ''}
    </Button>
    <Button size="icon" variant="ghost" aria-label="Draft history" title="Draft history" onClick={() => { setTab('History'); dialog.current?.showModal() }}><History /></Button>
    <dialog ref={dialog} aria-label="Draft manager" className="m-auto max-h-[80vh] w-[min(600px,90vw)] rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl backdrop:bg-black/60">
      <div className="flex items-center gap-2">
        {(['Queue','History'] as const).map(t => <Button key={t} size="sm" variant={t === tab ? 'default' : 'ghost'} onClick={() => setTab(t)}>{t}</Button>)}
        <Button className="ml-auto" size="icon" variant="ghost" aria-label="Close" onClick={() => dialog.current?.close()}><X /></Button>
      </div>
      <p className="my-4 text-sm text-muted-foreground">{tab === 'Queue' ? 'The next draft loads after a finished Live run. Interrupted drafts stay in place. Review its destination and press Start when ready.' : 'The last 12 versions are kept on this device. Restoring also loads the saved speed and countdown.'}</p>
      <div className="flex flex-wrap gap-2">
        {tab === 'Queue' ? <>
          <Button size="sm" disabled={running || !liveDraftSnapshot().trim()} onClick={() => {
            if (queueLiveDraft(liveDraftSnapshot())) setLiveDraft('')
          }}>Queue draft &amp; clear</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { queueImport.current = true; picker.current?.click() }}>Import files</Button>
        </> : <Button size="sm" variant="outline" disabled={!history.length} onClick={() => {
          if (window.confirm('Remove the saved draft history from this device?')) clearHistory()
        }}>Clear history</Button>}
      </div>
      {!entries.length && <p className="py-8 text-center text-sm text-muted-foreground">No drafts here yet.</p>}
      {entries.map((item, i) => <div className="mt-4 space-y-2 border-t border-border pt-3" key={item.time + '-' + i}>
        <div className="flex items-center gap-2">
          {tab === 'Queue' && <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-xs font-semibold text-primary">{i + 1}</span>}
          <p className="line-clamp-2 min-w-0 flex-1 break-words text-sm">{item.text}</p>
          {tab === 'Queue' && <>
            <Button size="icon" variant="ghost" disabled={i === 0} aria-label={'Move draft ' + (i + 1) + ' up'} onClick={() => moveQueued(i, -1)}><ArrowUp /></Button>
            <Button size="icon" variant="ghost" disabled={i === queue.length - 1} aria-label={'Move draft ' + (i + 1) + ' down'} onClick={() => moveQueued(i, 1)}><ArrowDown /></Button>
          </>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {tab === 'Queue' ? <>
            <input key={item.wpm} aria-label="Queued WPM" className="w-20 rounded-lg bg-secondary p-2" type="number" min="10" max="2000" defaultValue={item.wpm} onBlur={e => {
              const wpm = clampWpm(Number(e.target.value))
              e.target.value = String(wpm)
              editQueued(i, { wpm })
            }} /> WPM
            <select className="rounded-lg bg-secondary p-2" aria-label="Queued countdown" value={item.delay} onChange={e => editQueued(i, { delay: Number(e.target.value) })}>
              {LIVE_DELAY_PRESETS.map(p => <option key={p.ms} value={p.ms}>{p.label}</option>)}
            </select>
            <Button size="sm" variant="ghost" onClick={() => removeQueued(i)}>Remove</Button>
          </> : <span>{new Date(item.time).toLocaleString()} · {item.wpm} WPM</span>}
          <Button className="ml-auto" disabled={running} size="sm" variant="secondary" onClick={() => {
            if (tab === 'Queue') loadQueuedDraft(i)
            else restoreEntry(item)
            dialog.current?.close()
          }}>{tab === 'Queue' ? 'Load' : 'Restore'}</Button>
        </div>
      </div>)}
    </dialog>
  </>
}

export function Recovery({ onContinue }: { onContinue: (text: string) => void }) {
  const [saved, setSaved] = useState(readRecovery)
  if (!saved) return null
  return <div className="flex flex-wrap items-center gap-2 border-b border-primary/20 bg-primary/10 px-4 py-2 text-xs">
    <div className="min-w-0 flex-1">
      <strong>Stopped at character {saved.typed}. Check the cursor before resuming.</strong>
      <p className="truncate text-muted-foreground">Next · {saved.remaining.slice(0, 85)}</p>
    </div>
    <Button size="sm" variant="secondary" onClick={() => setLiveDraft(saved.remaining)}>Load rest</Button>
    <Button size="sm" onClick={() => onContinue(saved.remaining)}>Resume</Button>
    <button aria-label="Dismiss recovery" onClick={() => { discardRecovery(); setSaved(null) }}><X className="size-4" /></button>
  </div>
}

export function RunningText({ text, typed, fontSize }: { text: string; typed: number; fontSize: number }) {
  const current = useRef<HTMLElement>(null)
  const offsets = useMemo(() => {
    const boundaries = [0]
    for (const char of text) boundaries.push(boundaries[boundaries.length - 1] + char.length)
    return boundaries
  }, [text])
  const offset = offsets[typed] ?? text.length
  let left = offset
  while (left < text.length && /\s/.test(text[left])) left++
  while (left > 0 && !/\s/.test(text[left - 1]) && left < text.length) left--
  let right = left
  while (right < text.length && !/\s/.test(text[right])) right++
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }) }, [left])
  // Bound text layout work for long documents. Keep a generous context around the word.
  const start = offsets[Math.max(0, typed - 1200)] ?? 0
  const end = offsets[Math.min(offsets.length - 1, typed + 2000)]
  return <div style={{fontSize}} className="min-h-20 flex-1 select-copy overflow-auto whitespace-pre-wrap break-words px-6 py-5 leading-[1.8]">
    <span className="text-muted-foreground">{start > 0 && "…"}{text.slice(start, left)}</span>
    <mark ref={current} className="rounded bg-primary/25 text-foreground ring-2 ring-primary/35">{text.slice(left, right)}</mark>
    {text.slice(right, end)}{end < text.length && "…"}
  </div>
}
