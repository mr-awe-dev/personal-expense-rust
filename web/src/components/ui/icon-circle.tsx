import type * as React from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '~/lib/cn'

const TONE = {
  neutral: ['bg-icon-neutral-bg', 'text-icon-neutral'],
  pink: ['bg-pink-100', 'text-pink-500'],
  purple: ['bg-purple-100', 'text-purple-500'],
  orange: ['bg-orange-100', 'text-orange-500'],
  mint: ['bg-mint-100', 'text-mint-500'],
  blue: ['bg-primary-100', 'text-primary-500'],
  red: ['bg-red-100', 'text-red-500'],
  primarySolid: ['bg-primary-500', 'text-primary-foreground'],
} as const

export type IconTone = keyof typeof TONE

/** §7 IconCircle — bg tint-100 + ikon 500; ikon = 50% diameter (§3.2). */
export function IconCircle({
  size = 36,
  tone = 'neutral',
  icon: Icon,
  strokeWidth = 1.75,
  className,
  children,
}: {
  size?: number
  tone?: IconTone
  icon?: LucideIcon
  strokeWidth?: number
  className?: string
  children?: React.ReactNode
}) {
  const [bg, fg] = TONE[tone]
  return (
    <span
      aria-hidden
      data-slot="icon-circle"
      className={cn('grid shrink-0 place-items-center rounded-full', bg, fg, className)}
      style={{ width: size, height: size }}
    >
      {Icon ? (
        <Icon strokeWidth={strokeWidth} style={{ width: size / 2, height: size / 2 }} />
      ) : (
        children
      )}
    </span>
  )
}
