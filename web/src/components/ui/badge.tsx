import * as React from 'react'
import { cn } from '~/lib/cn'

const TONE = {
  red: 'bg-red-100 text-red-500',
  green: 'bg-mint-100 text-mint-500',
  orange: 'bg-orange-100 text-orange-500',
  neutral: 'bg-bg-muted text-text-muted',
} as const

/** §7 Badge — tinggi 30, angka bertanda; negatif merah, positif hijau [EKSTENSI]. */
export function Badge({
  tone = 'red',
  className,
  children,
  ...props
}: React.ComponentProps<'span'> & { tone?: keyof typeof TONE }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex h-[30px] shrink-0 items-center rounded-full px-2.5 text-[13px] leading-none font-medium tabular-nums',
        TONE[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
