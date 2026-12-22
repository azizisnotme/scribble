import { useState } from 'react'
import { ArrowRight, Check, ListPlus, PenLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { storageGetString, storageSetString } from '@/lib/storage'
import { queueLiveDraft } from '@/lib/live-draft'
import { useTypingRunning } from '@/lib/typing-session'
import { toast } from '@/lib/preferences'

const DRAFT_KEY = 'scribble_dashboard_draft_v1'

export function DraftingCard({ onSendToLive }: { onSendToLive: (text: string) => void }) {
  const [body, setBody] = useState(() => storageGetString(DRAFT_KEY))
  const [saved, setSaved] = useState(true)
  const running = useTypingRunning()
  const words = body.trim() ? body.trim().split(/\s+/).length : 0
  return <Card className="flex min-h-60 flex-col overflow-hidden">
    <div className="flex items-center gap-2 border-b border-border px-5 py-4">
      <PenLine className="size-4 text-primary" />
      <h2 className="text-sm font-semibold">Quick draft</h2>
      <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
        {saved ? <><Check className="size-3.5" /> {body ? 'Saved locally' : 'Autosave on'}</> : <b className="text-destructive">Save failed</b>}
      </span>
    </div>
    <textarea value={body} onChange={e => {
      setBody(e.target.value)
      setSaved(storageSetString(DRAFT_KEY, e.target.value))
    }} placeholder="Start writing here or paste a passage…" aria-label="Quick draft"
      className="min-h-24 flex-1 resize-none bg-transparent px-5 py-4 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"/>
    <div className="flex items-center gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
      <span className="mr-auto">{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</span>
      {!running && <Button variant="ghost" size="sm" disabled={!words} onClick={() => { if (queueLiveDraft(body)) toast('Draft added to the Live queue.') }}><ListPlus /> Queue</Button>}
      <Button variant="secondary" size="sm" disabled={!words} onClick={() => onSendToLive(body)}>{running ? 'Add to queue' : 'Send to Live'} <ArrowRight /></Button>
    </div>
  </Card>
}
