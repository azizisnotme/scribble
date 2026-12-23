import { cn } from '@/lib/utils'

export function ScribbleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-5 w-5', className)} aria-hidden>
      <path d="M5 16C15 3 27 2 20 10L9 22C4 28 10 29 16 23L22 17C27 12 26 16 24 20Q20 28 29 22" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ScribbleMarkBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'brand-mark grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground',
        className,
      )}
    >
      <ScribbleMark className="h-[26px] w-[26px]" />
    </span>
  )
}
