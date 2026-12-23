import { useMemo, useState } from 'react'
import { CopyPlus, Download, FilePlus2, Search, Send, Trash2 } from 'lucide-react'

import { NotebookArt } from '@/components/NotebookArt'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { loadNotes, saveNotes, selectNote, useSelectedNote, type Note } from '@/lib/notes'

export function Scribbles({ onSendToLive }: { onSendToLive: (text: string) => void }) {
  const [notes, setNotes] = useState<Note[]>(() => loadNotes())
  const selected = useSelectedNote()
  const activeId = notes.some(note => note.id === selected) ? selected : notes[0]?.id
  const [removed, setRemoved] = useState<Note[]>([])
  const [query, setQuery] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)

  const active = useMemo(() => notes.find((n) => n.id === activeId) ?? null, [notes, activeId])
  const visibleNotes = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return notes
    return notes.filter((note) => `${note.title}\n${note.body}`.toLowerCase().includes(needle))
  }, [notes, query])

  const persist = (next: Note[]) => {
    if (!saveNotes(next)) {
      setSaveError('Could not save. Export your text before leaving this page.')
      return false
    }
    setSaveError(null)
    setNotes(next)
    return true
  }

  const addNote = () => {
    const id = crypto.randomUUID()
    const note: Note = {
      id,
      title: 'Untitled scribble',
      body: '',
      updated: new Date().toISOString(),
    }
    if (persist([note, ...notes])) { setQuery(''); selectNote(id) }
  }

  const updateActive = (patch: Partial<Pick<Note, 'title' | 'body'>>) => {
    if (!active) return
    const next = notes.map((n) =>
      n.id === active.id ? { ...n, ...patch, updated: new Date().toISOString() } : n,
    )
    if (!persist(next)) setNotes(next)
  }

  const deleteActive = () => {
    if (!active) return
    const next = notes.filter((n) => n.id !== active.id)
    if (persist(next)) {
      setRemoved([active, ...removed])
      selectNote(next[0]?.id ?? null)
    }
  }

  const duplicateActive = () => {
    if (!active) return
    const copy = { ...active, id: crypto.randomUUID(), title: `${active.title} copy`, updated: new Date().toISOString() }
    if (persist([copy, ...notes])) { setQuery(''); selectNote(copy.id) }
  }

  const exportActive = () => {
    if (!active) return
    const blob = new Blob([active.body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${(active.title || 'scribble').replace(/[^\w.-]+/g, '_')}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid h-full min-h-0 gap-4 px-[var(--gutter)] pb-5 grid-cols-[clamp(180px,21vw,275px)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
      <Card className="flex max-h-full flex-col overflow-hidden border-border/60 p-3">
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <span className="text-[13px] font-semibold text-foreground">Library · {notes.length}</span>
          <Button type="button" size="sm" className="h-8 rounded-lg gap-1 px-2 text-[12px]" onClick={addNote}>
            <FilePlus2 className="h-3.5 w-3.5" strokeWidth={2} />
            New
          </Button>
        </div>
        <label className="mb-3 flex h-9 items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search scribbles"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground outline-none"
          />
        </label>
        {!!removed.length && <button className="mb-2 truncate rounded-lg bg-primary/10 p-2 text-xs font-semibold text-primary" onClick={() => {
          if (persist([removed[0], ...notes])) {
            selectNote(removed[0].id)
            setRemoved(removed.slice(1))
            setQuery('')
          }
        }}>Undo delete · {removed[0].title || 'Untitled'}</button>}
        {saveError && <p role="alert" className="pb-2 text-xs text-destructive">{saveError}</p>}
        {!!notes.length && !visibleNotes.length && <p className="p-3 text-xs text-muted-foreground">No matching scribbles.</p>}
        <div className="min-h-0 flex-1 space-y-1 overflow-auto pr-1">
          {notes.length === 0 && (
            <p className="px-2 py-6 text-center text-[12px] text-muted-foreground">No scribbles yet — create one.</p>
          )}
          {visibleNotes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => selectNote(n.id)}
              className={`flex w-full flex-col rounded-xl border px-3 py-2.5 text-left text-[13px] transition-colors ${
                n.id === activeId
                  ? 'border-primary/50 bg-primary/12 text-foreground'
                  : 'border-transparent bg-secondary/40 text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
              }`}
            >
              <span className="w-full truncate text-left text-sm font-semibold text-foreground">{n.title || 'Untitled'}</span>
              <span className="mt-1 w-full truncate text-left text-xs text-muted-foreground">{n.body.trim().slice(0, 80) || 'Empty scribble'}</span>
              <span className="mt-1.5 w-full truncate text-left text-[11px] opacity-80">{new Date(n.updated).toLocaleDateString()}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="flex min-h-0 min-w-0 flex-col overflow-auto">
        {active ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border/80 px-4 py-3">
              <input
                aria-label="Scribble title"
                value={active.title}
                onChange={(e) => updateActive({ title: e.target.value })}
                placeholder="Untitled scribble" className="mb-1 w-full rounded-md bg-transparent px-1 py-1 text-xl font-bold tracking-tight text-foreground"
              />
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 px-2 text-muted-foreground" onClick={duplicateActive}>
                <CopyPlus className="h-3.5 w-3.5" />
                Duplicate
              </Button>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 px-2 text-muted-foreground" onClick={exportActive}>
                <Download className="h-3.5 w-3.5" />
                Export
              </Button>
              <Button
                type="button"
                size="sm"
                className="ml-auto gap-1.5"
                disabled={!active.body.trim()}
                onClick={() => onSendToLive(active.body)}
              >
                <Send className="h-3.5 w-3.5" />
                Send to Live
              </Button>
              <Button type="button" variant="ghost" size="icon" title="Delete scribble" aria-label="Delete scribble" className="text-muted-foreground hover:text-destructive" onClick={deleteActive}>
                <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
              </Button>
            </div>
            <textarea
              aria-label="Scribble text"
              value={active.body}
              onChange={(e) => updateActive({ body: e.target.value })}
              placeholder="Start writing here…"
              className="min-h-32 flex-1 resize-none border-0 bg-transparent px-5 py-4 text-[16px] leading-[1.8] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
            />
            <div className="flex justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>{active.body.trim() ? active.body.trim().split(/\s+/).length : 0} words</span>
              <span>{saveError ? 'Unsaved changes' : 'Saved on this device'}</span>
            </div>
          </>
        ) : (
          <div className="grid flex-1 place-items-center p-5 text-center text-[13px] text-muted-foreground">
            <div><div className="mx-auto mb-3 h-[min(23vh,165px)]"><NotebookArt /></div>
              <h2 className="font-display text-2xl text-foreground">Your first scribble</h2>
              <p className="mb-5 mt-2">Save a passage here and send it to Live whenever you need it.</p>
              <Button onClick={addNote}>New scribble</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
