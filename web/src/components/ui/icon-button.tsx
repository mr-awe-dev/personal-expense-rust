import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import type { LucideIcon } from 'lucide-react'
import { cn } from '~/lib/cn'

/** §7 IconButton — 50×50 putih bulat, ikon --primary-500 stroke 1.75. */
export function IconButton({
  icon: Icon,
  label,
  tone = 'default',
  size = 50,
  iconSize = 24,
  asChild = false,
  className,
  children,
  ...props
}: React.ComponentProps<'button'> & {
  icon?: LucideIcon
  label: string
  tone?: 'onHero' | 'default'
  size?: number
  iconSize?: number
  asChild?: boolean
}) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      aria-label={label}
      data-slot="icon-button"
      data-tone={tone}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-bg-surface text-primary-500 transition duration-100 active:scale-[.98] active:opacity-95 disabled:pointer-events-none disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        tone === 'onHero' ? 'shadow-card' : 'shadow-soft',
        className,
      )}
      style={{ width: size, height: size }}
      {...props}
    >
      {asChild ? (
        children
      ) : Icon ? (
        <Icon aria-hidden strokeWidth={1.75} style={{ width: iconSize, height: iconSize }} />
      ) : null}
    </Comp>
  )
}
