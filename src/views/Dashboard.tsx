import { useMemo } from 'react'
import { ArrowUpRight, Bot, FileText, Keyboard, ScanText } from 'lucide-react'

import { OcrCard } from '@/components/OcrCard'
import { DraftingCard } from '@/components/DraftingCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { NavId } from '@/components/Sidebar'
import { readAnalyticsSummary } from '@/lib/local-engine'
import { useAppPolicy } from '@/lib/app-policy'
import { useLiveDraft, useQueue, readRecovery } from '@/lib/live-draft'
import { useTypingSession } from '@/lib/typing-session'

interface DashboardProps {
  onNavigate: (id: NavId) => void
  onSendToLive: (text: string) => void
}

export function Dashboard({ onNavigate, onSendToLive }: DashboardProps) {
  const { running, typed, total } = useTypingSession()
  const queue = useQueue()
  const recovery = !running && readRecovery()
  const policy = useAppPolicy()
  const stats = useMemo(() => running ? {} : readAnalyticsSummary(1), [running]) as { today_words?: number; today_sessions?: number; lifetime_words?: number }
  const liveDraft = useLiveDraft()


  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-auto px-6 pb-6 pt-4">
      <Card className="relative shrink-0 overflow-hidden border-border/50 p-6 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-10 h-24 w-40 rounded-full bg-paper/10 blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            {(policy.welcomeTitle || policy.welcomeBody) && (
              <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3">
                {policy.welcomeTitle && <p className="text-[13px] font-semibold text-foreground">{policy.welcomeTitle}</p>}
                {policy.welcomeBody && <p className="mt-1 text-[13px] text-muted-foreground">{policy.welcomeBody}</p>}
              </div>
            )}
            <p className="eyebrow">{policy.dashboardKicker || new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h2 className="font-display text-[clamp(1.7rem,2.4vw+0.8rem,2.6rem)] leading-[1.05] tracking-tight text-foreground">
              {policy.dashboardHeadline || (running ? 'Typing in progress' : recovery ? 'Continue where you stopped' : 'Your writing desk')}
            </h2>
            <p className="max-w-xl text-[14px] leading-relaxed text-muted-foreground">
              {recovery ? 'Review the remaining text in Live before resuming.' : 'Import a document, organize your queue or start a fresh draft.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="rounded-full px-5 font-semibold" onClick={() => onNavigate('live')}>
              {recovery ? 'Review draft' : 'Open Live'}
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid shrink-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            id: 'live' as const,
            Icon: Keyboard,
            title: running ? 'Typing now' : 'Live draft',
            detail: running
              ? `${typed}/${total} characters`
              : liveDraft
                ? `${Array.from(liveDraft).length} characters ready`
                : 'Start a new typing run',
          },
          {
            id: 'analytics' as const,
            Icon: FileText,
            title: running ? 'Progress' : 'Today',
            detail: running ? Math.round(typed * 100 / Math.max(1, total)) + '% complete' : `${stats.today_words ?? 0} words · ${stats.today_sessions ?? 0} sessions`,
          },
          {
            id: 'live' as const,
            Icon: ScanText,
            title: 'Document queue',
            detail: queue.length ? queue.length + ' waiting' : 'Queue is empty',
          },
          {
            id: 'scribble-ai' as const,
            Icon: Bot,
            title: 'Scribble AI',
            detail: 'Draft or revise on this PC',
          },
        ].map(({ id, Icon, title, detail }) => (
          <button key={title} type="button" className="text-left" onClick={() => onNavigate(id)}>
            <Card className="h-full border-border/50 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[13px] font-semibold text-foreground">{title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{detail}</p>
            </Card>
          </button>
        ))}
      </div>

      <div className="grid min-h-[400px] flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(270px,34%)_minmax(0,1fr)]">
        <OcrCard className="min-h-[380px] lg:min-h-0" advanced={false} onSendToLive={onSendToLive} />
        <DraftingCard onSendToLive={onSendToLive} />
      </div>
    </div>
  )
}
