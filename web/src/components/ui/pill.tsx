import * as React from 'react'
import { cn } from '~/lib/cn'

const TONE = {
  pink: 'bg-pink-100 text-pink-text',
  muted: 'bg-bg-muted text-text-muted',
  primary: 'bg-primary-100 text-primary-500',
} as const

const BASE =
  'inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-3 text-label font-medium tabular-nums'

/** §7 Pill — tinggi 30; §6.1 pill bulan "Sep +19%" (bg --pink-100, teks --pink-text). */
export function Pill({
  tone = 'pink',
  iconRight,
  className,
  children,
  ...props
}: React.ComponentProps<'span'> & { tone?: keyof typeof TONE; iconRight?: React.ReactNode }) {
  return (
    <span data-slot="pill" className={cn(BASE, TONE[tone], className)} {...props}>
      {children}
      {iconRight ? (
        <span aria-hidden className="flex size-3.5 items-center justify-center">
          {iconRight}
        </span>
      ) : null}
    </span>
  )
}

/** Pill yang bisa ditekan (trigger bottom-sheet periode pada Dashboard). */
export function PillButton({
  tone = 'pink',
  iconRight,
  className,
  children,
  ...props
}: React.ComponentProps<'button'> & { tone?: keyof typeof TONE; iconRight?: React.ReactNode }) {
  return (
    <button
      type="button"
      data-slot="pill-button"
      className={cn(
        BASE,
        TONE[tone],
        'relative transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        // §11 tap target ≥44 meski tinggi visual 30
        "after:absolute after:inset-x-0 after:-top-[7px] after:-bottom-[7px] after:content-['']",
        className,
      )}
      {...props}
    >
      {children}
      {iconRight ? (
        <span aria-hidden className="flex size-3.5 items-center justify-center">
          {iconRight}
        </span>
      ) : null}
    </button>
  )
}
