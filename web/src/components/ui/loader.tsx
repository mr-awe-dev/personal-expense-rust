import { cn } from '~/lib/cn'
import { STRINGS } from '~/lib/strings'

const SPOKE_COUNT = 12
const SPOKE_CYCLE_MS = 1000

export function SpokeLoader({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('spoke-loader', className)}>
      {Array.from({ length: SPOKE_COUNT }, (_, i) => (
        <i
          key={i}
          style={{
            transform: `translate(-50%, -50%) rotate(${i * (360 / SPOKE_COUNT)}deg) translateY(calc(var(--spoke-size) * -0.31))`,
            opacity: 1 - (i * 0.85) / SPOKE_COUNT,
            animationDelay: `${(i * SPOKE_CYCLE_MS) / SPOKE_COUNT}ms`,
          }}
        />
      ))}
    </span>
  )
}

export function FullScreenLoader({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex min-h-dvh flex-col items-center justify-center gap-4 bg-background text-muted-foreground',
        className,
      )}
    >
      <SpokeLoader className="[--spoke-size:2.5rem]" />
      <span className="text-sm">{STRINGS.common.loading}</span>
    </div>
  )
}

export function InlineLoader({ className }: { className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center gap-2 text-sm', className)}>
      <SpokeLoader className="[--spoke-size:1.25rem]" />
      <span>{STRINGS.common.loading}</span>
    </div>
  )
}
