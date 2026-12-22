import { OcrCard } from '@/components/OcrCard'

export function OcrScanner({ onSendToLive }: { onSendToLive?: (text: string) => void }) {
  return (
    <div className="@container h-full min-h-0 px-5 py-4">
      <div className="mx-auto grid h-full max-w-6xl grid-cols-1 gap-5 @[800px]:grid-cols-[minmax(0,1fr)_252px]">
        <OcrCard onSendToLive={onSendToLive} />
        <aside className="hidden space-y-5 overflow-auto rounded-2xl border border-border/70 bg-card/60 p-5 @[800px]:block">
          <h2 className="eyebrow">Scan guide</h2>
          {[
            ['Choose a language', 'Match the page language. Scribble downloads language data on first use.'],
            ['Select a layout', 'Use Single line for labels or Scattered text for receipts. For full pages, try Auto.'],
            ['Check small details', 'Zoom into the original and compare punctuation, dates and numbers. Edit the result before sending to Live.'],
          ].map(([title, note], i) => <div key={title}>
            <span className="mb-2 grid size-7 place-items-center rounded-lg bg-primary/15 font-mono text-xs text-primary">0{i + 1}</span>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{note}</p>
          </div>)}
        </aside>
      </div>
    </div>
  )
}
