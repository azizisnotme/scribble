import { cn } from '@/lib/utils'

export function ScribbleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-5 w-5', className)} aria-hidden>
      <path d="M4 20C9 10 27 1 24 8S-1 31 10 27c6-2 14-14 13-10s-7 11 5 4" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ScribbleMarkBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-primary text-primary-foreground shadow-sm',
        className,
      )}
    >
      <ScribbleMark className="h-[26px] w-[26px]" />
    </span>
  )
}
