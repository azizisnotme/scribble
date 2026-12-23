import { useState } from 'react'
import { Check, Copy, FilePlus2, Search, Send, Trash2 } from 'lucide-react'

import { toast } from '@/lib/preferences'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { storageGetJson, storageSetJson } from '@/lib/storage'

interface Template {
  id: string
  title: string
  body: string
}

const TEMPLATE_KEY = 'scribble_templates_v1'
const PRESETS: Template[] = [
  {
    id: 'meeting-recap',
    title: 'Meeting recap email',
    body: `Hi everyone,\n\nQuick recap from today's sync:\n- …\n- …\n\nNext steps:\n1. …\n\nThanks,\n`,
  },
  {
    id: 'customer-follow-up',
    title: 'Customer follow-up',
    body: `Hi [Name],\n\nFollowing up on our conversation about …\n\nHappy to dive deeper whenever convenient.\n\nBest,\n`,
  },
  {
    id: 'bug-report',
    title: 'Bug report skeleton',
    body: `Summary:\nSteps:\n1.\n2.\n\nExpected:\nActual:\nLogs:\n`,
  },
  {
    id: 'ai-tone',
    title: 'Personal AI tone (paste into AI Core)',
    body: `Reply as a concise productivity copilot. Prefer short paragraphs and bullet lists.`,
  },
]

function loadTemplates(): Template[] {
  const parsed = storageGetJson<Template[] | null>(TEMPLATE_KEY, null)
  return Array.isArray(parsed) ? parsed : PRESETS
}

export function Templates({ onSendToLive }: { onSendToLive: (text: string) => void }) {
  const [templates, setTemplates] = useState(loadTemplates)
  const [removed, setRemoved] = useState<Template[]>([])
  const [query, setQuery] = useState('')
  const visible = templates.filter(item => (item.title + ' ' + item.body).toLowerCase().includes(query.trim().toLowerCase()))
  const [copied, setCopied] = useState<string | null>(null)

  const persist = (next: Template[]) => {
    setTemplates(next)
    storageSetJson(TEMPLATE_KEY, next)
  }

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(id)
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      setCopied(null)
      toast('Clipboard unavailable. Select the template text and press Ctrl C.')
    }
  }

  const addTemplate = () => {
    setQuery('')
    persist([{ id: crypto.randomUUID(), title: 'New template', body: '' }, ...templates])
  }

  const updateTemplate = (id: string, patch: Partial<Template>) => {
    persist(templates.map((template) => (template.id === id ? { ...template, ...patch } : template)))
  }

  return (
    <div className="@container h-full min-h-0 overflow-auto px-[var(--gutter)] pb-6">
      <div className="mx-auto grid max-w-[1400px] gap-4">
        <div className="flex items-center gap-3">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 text-muted-foreground focus-within:border-primary">
            <Search className="size-4" />
            <input className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none focus-visible:outline-none"
              type="search" value={query} aria-label="Search templates" placeholder="Search templates…" onChange={e => setQuery(e.target.value)} />
          </label>
          <Button type="button" className="rounded-xl" onClick={addTemplate}><FilePlus2 /> New template</Button>
          {removed.length > 0 && <Button variant="secondary" onClick={() => { setQuery(''); persist([removed[0], ...templates]); setRemoved(removed.slice(1)) }}>Undo delete</Button>}
        </div>
        {!templates.length && <Button variant="outline" onClick={() => { setQuery(''); persist(PRESETS); setRemoved([]) }}>Restore starter templates</Button>}
        <div className="grid gap-4 @[610px]:grid-cols-2 @[1110px]:grid-cols-3">
          {!visible.length && templates.length > 0 && <p className="text-sm text-muted-foreground">No templates match that search.</p>}
          {visible.map((template) => (
            <Card key={template.id} className="flex min-w-0 flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <input
                  value={template.title}
                  onChange={(event) => updateTemplate(template.id, { title: event.target.value })}
                  className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-1 text-[16px] font-bold tracking-tight text-foreground outline-none"
                  aria-label="Template title"
                />
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Delete template" onClick={() => { setRemoved([template, ...removed]); persist(templates.filter(item => item.id !== template.id)) }}>
                  <Trash2 />
                </Button>
              </div>
              <textarea
                value={template.body}
                onChange={(event) => updateTemplate(template.id, { body: event.target.value })}
                placeholder="Write the reusable text…"
                aria-label={'Template body for ' + (template.title || 'Untitled')}
                className="mt-3 min-h-44 flex-1 resize-y rounded-xl border border-border/60 bg-background/55 p-3 text-sm leading-relaxed text-foreground outline-none focus:border-primary/70"
              />
              <div className="mt-3 flex flex-wrap justify-between gap-2">
                <Button type="button" size="sm" variant="secondary" className="rounded-xl" onClick={() => void copy(template.id, template.body)}>
                  {copied === template.id ? <Check /> : <Copy />}
                  {copied === template.id ? 'Copied' : 'Copy'}
                </Button>
                <Button type="button" size="sm" variant="outline" className="rounded-xl text-primary" disabled={!template.body.trim()} onClick={() => onSendToLive(template.body)}>
                  <Send />
                  Send to Live
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
