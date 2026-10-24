import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '~/lib/cn'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition duration-100 active:scale-[.98] active:opacity-95 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  {
    variants: {
      variant: {
        primary: 'bg-primary-500 text-primary-foreground hover:bg-primary-400',
        default: 'bg-primary-500 text-primary-foreground hover:bg-primary-400',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline: 'border border-input bg-bg-surface text-text-strong hover:bg-accent',
        secondary: 'bg-bg-muted text-text-strong hover:bg-bg-muted/80',
        ghost: 'text-text-strong hover:bg-accent',
        link: 'rounded-none bg-transparent text-primary-500 underline-offset-4 hover:underline active:scale-100',
      },
      size: {
        default: 'tap-target px-4 py-2 text-sm',
        inline: 'h-[46px] px-6 text-base font-medium',
        full: 'h-[60px] w-full px-6 text-base font-medium',
        sm: 'h-9 px-3 text-xs',
        lg: 'tap-target px-6 text-base',
        icon: 'tap-target',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  fullWidth = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; fullWidth?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), fullWidth && 'w-full', className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
