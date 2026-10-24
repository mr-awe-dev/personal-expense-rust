import type { ReactNode } from 'react'
import { cn } from '~/lib/cn'
import { STRINGS } from '~/lib/strings'

export function PageHeader({
  title,
  description,
  action,
  tone = 'default',
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'hero'
}) {
  const hero = tone === 'hero'
  return (
    <header className={cn('flex items-start justify-between gap-3 px-4 pt-6 pb-4', hero && 'pb-3')}>
      <div>
        <h1
          className={cn(
            'tracking-tight',
            hero
              ? 'text-[1.75rem] leading-8 font-semibold text-primary-foreground'
              : 'text-xl font-semibold',
          )}
        >
          {title}
        </h1>
        {description ? (
          <p className={cn('text-sm', hero ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </header>
  )
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-6">{children}</div>
}

export function PageShell({
  title,
  description,
  action,
  tone = 'default',
  hero,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'hero'
  hero?: ReactNode
  children: ReactNode
}) {
  if (tone !== 'hero') {
    return (
      <>
        <PageHeader title={title} description={description} action={action} />
        <PageBody>{children}</PageBody>
      </>
    )
  }
  return (
    <>
      <div className="hero-teal pt-[var(--spacing-safe-t)] pb-8">
        <PageHeader tone="hero" title={title} description={description} action={action} />
        {hero}
      </div>
      <PageBody>{children}</PageBody>
    </>
  )
}

export function PlaceholderNotice({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{STRINGS.app.name}</p>
      <p className="mt-1">{message}</p>
    </div>
  )
}
