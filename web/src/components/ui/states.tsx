import {
  AlertCircle,
  CloudOff,
  LogIn,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldX,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import { ApiError, NetworkError } from '~/api/mutator'
import { Button } from '~/components/ui/button'
import { cn } from '~/lib/cn'
import { STRINGS } from '~/lib/strings'

type ErrorKind = 'generic' | 'notFound' | 'auth' | 'forbidden' | 'network' | 'server' | 'rate'

const VARIANTS: Record<ErrorKind, { icon: LucideIcon; title: string }> = {
  notFound: { icon: SearchX, title: STRINGS.errors.state.notFoundTitle },
  auth: { icon: LogIn, title: STRINGS.errors.state.authTitle },
  forbidden: { icon: ShieldX, title: STRINGS.errors.state.forbiddenTitle },
  network: { icon: CloudOff, title: STRINGS.errors.state.networkTitle },
  server: { icon: ServerCrash, title: STRINGS.errors.state.serverTitle },
  rate: { icon: Timer, title: STRINGS.errors.state.rateTitle },
  generic: { icon: AlertCircle, title: STRINGS.errors.state.genericTitle },
}

function errorKind(error: unknown): ErrorKind {
  if (error instanceof NetworkError) return 'network'
  if (error instanceof ApiError) {
    if (error.status === 404) return 'notFound'
    if (error.isUnauthorized) return 'auth'
    if (error.isForbidden) return 'forbidden'
    if (error.status === 429) return 'rate'
    if (error.status >= 500) return 'server'
  }
  return 'generic'
}

export function ErrorState({
  message,
  onRetry,
  error,
  className,
}: {
  message: string
  onRetry?: () => void
  error?: unknown
  className?: string
}) {
  const variant = VARIANTS[errorKind(error)]
  const status = error instanceof ApiError ? error.status : null
  const code = error instanceof ApiError ? error.code : null
  const Icon = variant.icon

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center rounded-[var(--r-xl)] bg-bg-surface px-6 py-10 text-center shadow-card',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-primary-100 text-primary-500">
        <Icon aria-hidden strokeWidth={1.75} />
      </span>
      <div className="mt-4 flex flex-col gap-1">
        <h3 className="text-base font-semibold text-text-strong">{variant.title}</h3>
        <p className="max-w-xs text-sm text-text-muted">{message}</p>
      </div>
      {status !== null || code !== null ? (
        <span className="mt-4 rounded-full bg-bg-muted px-3 py-1 text-xs font-medium text-text-muted">
          {status !== null ? status : ''}
          {status !== null && code ? ' · ' : ''}
          {code ?? ''}
        </span>
      ) : null}
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-5 rounded-full"
          onClick={onRetry}
        >
          <RefreshCw aria-hidden className="size-4" />
          {STRINGS.common.retry}
        </Button>
      ) : null}
    </div>
  )
}

export function EmptyState({ message, className }: { message: string; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-[var(--r-md)] bg-bg-muted p-6 text-center text-sm text-text-muted',
        className,
      )}
    >
      {message}
    </div>
  )
}
