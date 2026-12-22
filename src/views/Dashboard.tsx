import { useMemo } from 'react'
import { ArrowRight, ArrowUpRight, BarChart3, FileText, Keyboard, ScanText, Sparkles, type LucideIcon } from 'lucide-react'
import { DeskArt } from '@/components/DeskArt'
import { DraftingCard } from '@/components/DraftingCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { NavId } from '@/components/Sidebar'
import { readAnalyticsSummary } from '@/lib/local-engine'
import { useAppPolicy } from '@/lib/app-policy'
import { useLiveDraft, useQueue, readRecovery } from '@/lib/live-draft'
import { useTypingRunning } from '@/lib/typing-session'

interface DashboardProps {
  onNavigate: (id: NavId) => void
  onSendToLive: (text: string) => void
  hidden?: NavId[]
}

const tools: [NavId, LucideIcon, string, string, string][] = [
  ['ocr', ScanText, 'Extract text', 'From an image or screenshot', 'text-teal-400 bg-teal-400/12'],
  ['templates', FileText, 'Templates', 'Start with reusable text', 'text-amber-400 bg-amber-400/12'],
  ['scribble-ai', Sparkles, 'Scribble AI', 'Write or revise on this PC', 'text-violet-400 bg-violet-400/12'],
]

function Activity({ onOpen }: {onOpen: () => void}) {
  const stats = readAnalyticsSummary(7) as { today_words: number; today_sessions: number; recent_days: {date:string;words:number}[] }
  const days = Array.from({length:7}, (_, i) => {
    const date = new Date()
    date.setUTCDate(date.getUTCDate() - 6 + i)
    const key = date.toISOString().slice(0,10)
    return { key, label: date.toLocaleDateString(undefined, { weekday:'short', timeZone:'UTC' }), words: stats.recent_days.find(day => day.date === key)?.words ?? 0 }
  })
  const max = Math.max(1, ...days.map(day => day.words))
  return <Card className="flex flex-col p-5">
    <button className="group flex items-center gap-2 text-sm font-semibold" onClick={onOpen}>
      <BarChart3 className="size-4 text-primary" /> Writing activity
      <ArrowUpRight className="ml-auto size-4 text-muted-foreground group-hover:text-primary" />
    </button>
    <div className="mt-4 flex items-baseline gap-2">
      <strong className="text-3xl font-semibold tracking-tight tabular-nums">{stats.today_words.toLocaleString()}</strong>
      <span className="text-xs text-muted-foreground">words today</span>
    </div>
    <p className="mt-1 text-xs text-muted-foreground">{stats.today_sessions} {stats.today_sessions === 1 ? 'session' : 'sessions'} today</p>
    <div className="mt-5 flex min-h-20 flex-1 gap-2" aria-label="Words in the past seven days">
      {days.map(({ key, label, words }, index) => <div key={key} className="flex flex-1 flex-col gap-2 text-center" title={key + ' · ' + words + ' words'}>
        <div className="relative min-h-10 flex-1 rounded-md bg-secondary/65">
          <div className={'absolute inset-x-0 bottom-0 rounded-md ' + (index === 6 ? 'bg-primary' : 'bg-primary/55')} style={{height: words ? Math.max(6, 100*words/max)+'%' : '2px'}} />
        </div>
        <span className={'text-[11px] ' + (index === 6 ? 'font-semibold text-primary' : 'text-muted-foreground')}>{label}<span className="sr-only"> {words} words</span></span>
      </div>)}
    </div>
  </Card>
}

export function Dashboard({ onNavigate, onSendToLive, hidden = [] }: DashboardProps) {
  const running = useTypingRunning()
  const queue = useQueue()
  const recovery = !running && readRecovery()
  const policy = useAppPolicy()
  const draft = useLiveDraft()
  const words = useMemo(() => draft.trim() ? draft.trim().split(/\s+/).length : 0, [draft])
  const live = !hidden.includes('live')
  const shortcuts = tools.filter(([id]) => !hidden.includes(id))
  return <div className="@container h-full overflow-auto">
    <div className="mx-auto flex min-h-full max-w-[1350px] flex-col gap-4 p-5 @[960px]:px-7">
      {(policy.welcomeTitle || policy.welcomeBody) && <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
        <b>{policy.welcomeTitle}</b> {policy.welcomeBody}
      </div>}
      <section className="desk-banner relative flex min-h-[192px] items-center overflow-hidden rounded-[20px] p-6 @[850px]:px-9">
        <div className="relative z-10 max-w-[65%] space-y-3">
          <p className="eyebrow">{policy.dashboardKicker || new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h2 className="font-display text-[clamp(28px,3.8cqw,46px)] leading-tight tracking-tight">
            {policy.dashboardHeadline || (running ? 'Typing in progress' : live && recovery ? 'Pick up where you left off' : 'Your writing desk')}
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {!live ? 'Browse your writing tools below.' : running ? 'Check your progress or pause the current session.' : recovery ? 'Review the remaining text in Live before resuming.' : words ? words.toLocaleString() + ' words in Live' + (queue.length ? ' · ' + queue.length + ' queued' : '') : 'Prepare a draft, choose where to type, and set your pace.'}
          </p>
          {live && <Button className="mt-1 h-10 rounded-lg px-4" onClick={() => onNavigate('live')}>
            <Keyboard /> {running ? 'View session' : recovery ? 'Review draft' : words ? 'Continue in Live' : 'Open Live'} <ArrowRight />
          </Button>}
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[40%] max-w-[470px]"><DeskArt /></div>
      </section>
      {shortcuts.length > 0 && <div className="grid gap-3 @[600px]:grid-flow-col @[600px]:auto-cols-fr">
        {shortcuts.map(([id, Icon, title, detail, color]) => <button key={id} onClick={() => onNavigate(id)}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 text-left hover:border-primary/60 hover:bg-accent">
          <span className={'grid size-10 shrink-0 place-items-center rounded-xl ' + color}><Icon className="size-5" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold">{title}</strong>
          <span className="mt-1 hidden text-xs text-muted-foreground @[800px]:block">{detail}</span></span>
          <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
        </button>)}
      </div>}
      <div className={'grid min-h-60 flex-1 gap-5 ' + (live && !hidden.includes('analytics') ? '@[750px]:grid-cols-[1.7fr_1fr]' : '')}>
        {live && <DraftingCard onSendToLive={onSendToLive} />}
        {!hidden.includes('analytics') && <Activity onOpen={() => onNavigate('analytics')} />}
      </div>
    </div>
  </div>
}
