import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CornerDownLeft, NotebookPen, Search, Settings, X } from 'lucide-react'
import { NAV, type NavId } from '@/components/Sidebar'
import { loadNotes, selectNote, type Note } from '@/lib/notes'
import { LiveShortcutsMenu } from '@/components/LiveShortcutsMenu'
import { ThemeMenu } from './ThemePicker'
import { cn } from '@/lib/utils'

interface HeaderProps {
  title: string
  onNavigate: (id: NavId) => void
  isAdmin: boolean
  hidden: NavId[]
}

export function Header({ title, onNavigate, isAdmin, hidden }: HeaderProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [index, setIndex] = useState(0)
  const showNotes = !hidden.includes('scribbles')
  const open = () => {
    if (document.querySelector('dialog[open], [aria-modal="true"]')) return
    setQuery('')
    setIndex(0)
    setNotes(showNotes ? loadNotes() : [])
    dialog.current?.showModal()
    input.current?.focus()
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else open()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  const term = query.trim().toLowerCase()
  const pages = [...NAV, { id: 'settings' as const, label: 'Settings', Icon: Settings }]
    .filter(page => (page.id !== 'admin' || isAdmin) && !hidden.includes(page.id))
    .filter(page => (page.label + ' ' + page.id + (page.id === 'live' ? ' type typing word google docs queue import speed' : '')).toLowerCase().includes(term))
    .map(page => ({...page, note: ''}))
  const results = [...pages, ...(showNotes ? notes : [])
    .filter(note => !term || note.title.toLowerCase().includes(term) || note.body.toLowerCase().includes(term))
    .map(note => ({id:'scribbles' as const, note:note.id, label:note.title || 'Untitled', Icon:NotebookPen}))]
  function choose(i: number) {
    const item = results[i]
    if (!item) return
    dialog.current?.close()
    setNotes([])
    if (item.note) selectNote(item.note)
    onNavigate(item.id)
  }
  useEffect(() => {
    if (dialog.current?.open) document.getElementById('result-' + index)?.scrollIntoView?.({block:'nearest'})
  }, [index, query])

  return <header className="workspace-head flex shrink-0 items-center gap-3">
    <h1 className="min-w-0 flex-1 truncate text-[23px] font-bold tracking-[-.04em]">{title}</h1>
    <button onClick={open} aria-label="Search pages and scribbles" aria-keyshortcuts="Control+k"
      className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-[13px] text-muted-foreground hover:border-primary/60 hover:text-foreground">
      <Search className="size-4" /> <span className="hidden min-[930px]:inline min-[1080px]:w-27 text-left">Search Scribble</span><kbd className="ml-2 text-[11px] text-muted-foreground">Ctrl K</kbd>
    </button>
    <LiveShortcutsMenu />
    <dialog ref={dialog} aria-label="Search Scribble" onClose={() => setNotes([])}
      className="m-auto w-[min(530px,88vw)] rounded-2xl border border-border bg-card text-foreground shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <Search className="size-5 text-primary" />
        <input ref={input} role="combobox" aria-expanded="true" aria-controls="quick-results" aria-autocomplete="list"
          aria-activedescendant={results[index] ? 'result-' + index : undefined}
          aria-label="Search" placeholder={showNotes ? 'Find a page or saved scribble…' : 'Find a page…'} className="min-w-0 flex-1 bg-transparent text-base focus-visible:!outline-none"
          value={query} onChange={e => { setQuery(e.target.value); setIndex(0) }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') { e.preventDefault(); choose(index) }
            if (results.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
              e.preventDefault()
              setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
            }
          }} />
        <button aria-label="Close search" onClick={() => dialog.current?.close()}><X className="size-4" /></button>
      </div>
      <div id="quick-results" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-auto p-2">
        {!results.length && <p className="p-5 text-sm text-muted-foreground">No matches. Try a shorter search.</p>}
        {results.map(({id, label, Icon, note}, i) => <button id={'result-' + i} key={note || id} role="option" tabIndex={-1} aria-selected={index === i}
          className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-secondary', index === i && 'bg-primary/15 text-primary')}
          onClick={() => choose(i)}>
          <Icon className="size-4 shrink-0" /><span className="flex-1 truncate">{label}</span>
          {note && <span className="text-xs text-muted-foreground">My Scribbles</span>}
          {index === i ? <CornerDownLeft className="size-4" /> : <ArrowUpRight className="size-3.5 opacity-40" />}
        </button>)}
      </div>
      <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">↑ ↓ Navigate · Enter Open · Esc Close</p>
    </dialog>
    {title !== 'Settings' && <ThemeMenu />}
  </header>
}
