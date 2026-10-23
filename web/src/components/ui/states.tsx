import { AlertCircle } from 'lucide-react'
import { cn } from '~/lib/cn'

export function ErrorState({
  message,
  onRetry,
  className,
}: {
  message: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm',
        className,
      )}
    >
      <p className="flex items-start gap-2 text-destructive-foreground">
        <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span>{message}</span>
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="tap-target rounded-lg border border-input bg-background px-3 text-sm font-medium hover:bg-accent"
        >
          Coba lagi
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({ message, className }: { message: string; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground',
        className,
      )}
    >
      {message}
    </div>
  )
}