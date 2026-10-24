import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cn } from '~/lib/cn'

/**
 * §7 ListRow — satu tap target (<button> atau <a> via asChild).
 * leading · blok teks (title + subtitle) · trailing.
 */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  asChild = false,
  className,
  children,
  ...props
}: React.ComponentProps<'button'> & {
  leading?: React.ReactNode
  title?: React.ReactNode
  subtitle?: React.ReactNode
  trailing?: React.ReactNode
  asChild?: boolean
}) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="list-row"
      className={cn(
        'flex w-full items-center gap-3 rounded-[var(--r-md)] text-left transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          {leading}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-row-title font-medium text-text-strong">
              {title}
            </span>
            {subtitle ? (
              <span className="block truncate text-caption text-text-muted">{subtitle}</span>
            ) : null}
          </span>
          {trailing ? <span className="flex shrink-0 items-center">{trailing}</span> : null}
        </>
      )}
    </Comp>
  )
}
