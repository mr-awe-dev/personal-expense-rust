import { LoaderCircle } from 'lucide-react'
import { cn } from '~/lib/cn'
import { STRINGS } from '~/lib/strings'

export function FullScreenLoader({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-muted-foreground',
        className,
      )}
    >
      <LoaderCircle aria-hidden className="size-6 animate-spin" />
      <span className="text-sm">{STRINGS.common.loading}</span>
    </div>
  )
}

export function InlineLoader({ className }: { className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center gap-2 text-sm', className)}>
      <LoaderCircle aria-hidden className="size-4 animate-spin" />
      <span>{STRINGS.common.loading}</span>
    </div>
  )
}