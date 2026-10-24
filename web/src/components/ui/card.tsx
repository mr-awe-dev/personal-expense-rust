import * as React from 'react'
import { cn } from '~/lib/cn'

const RADIUS = {
  xl: 'rounded-[var(--r-xl)]',
  lg: 'rounded-[var(--r-lg)]',
  md: 'rounded-[var(--r-md)]',
} as const

const TONE = {
  surface: 'bg-bg-surface text-text-strong',
  muted: 'bg-bg-muted text-text-strong',
} as const

const SHADOW = {
  card: 'shadow-card',
  soft: 'shadow-soft',
  none: '',
} as const

/** §7 Card — putih/muted, tanpa border, dibedakan hanya oleh bayangan lembut. */
export function Card({
  radius = 'lg',
  tone = 'surface',
  shadow = 'card',
  className,
  ...props
}: React.ComponentProps<'div'> & {
  radius?: keyof typeof RADIUS
  tone?: keyof typeof TONE
  shadow?: keyof typeof SHADOW
}) {
  return (
    <div
      data-slot="card"
      className={cn('border-0', RADIUS[radius], TONE[tone], SHADOW[shadow], className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('flex flex-col gap-1 p-4', className)} {...props} />
}

export function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-title"
      className={cn('text-section leading-[var(--text-section--line-height)] font-medium text-text-strong', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-description"
      className={cn('text-body-muted text-text-muted', className)}
      {...props}
    />
  )
}

export function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('p-4 pt-0', className)} {...props} />
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-footer" className={cn('flex items-center p-4 pt-0', className)} {...props} />
  )
}
