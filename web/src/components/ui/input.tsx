import * as React from 'react'
import { cn } from '~/lib/cn'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'tap-target w-full rounded-full border-0 bg-bg-muted px-4 text-base text-text-strong outline-none transition-colors',
        'placeholder:text-text-faint focus-visible:ring-2 focus-visible:ring-ring',
        'aria-invalid:ring-2 aria-invalid:ring-red-500',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
