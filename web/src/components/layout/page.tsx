import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { HexagonIcon } from '~/components/ui/hexagon-icon'
import { IconButton } from '~/components/ui/icon-button'
import { cn } from '~/lib/cn'
import { STRINGS } from '~/lib/strings'

export function PageHeader({
  title,
  description,
  action,
  tone = 'default',
  settingsLink = true,
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'hero'
  settingsLink?: boolean
}) {
  const hero = tone === 'hero'
  return (
    <header
      className={cn(
        'flex items-start justify-between gap-3 px-[var(--page-x)] pt-[calc(env(safe-area-inset-top)+22px)] pb-4',
        hero && 'pb-3',
      )}
    >
      <div className="min-w-0">
        <h1
          className={cn(
            'truncate text-page-title font-medium',
            hero ? 'text-white' : 'text-text-strong',
          )}
        >
          {title}
        </h1>
        {description ? (
          <p className={cn('text-body-muted', hero ? 'text-white/85' : 'text-text-muted')}>
            {description}
          </p>
        ) : null}
      </div>
      {action ??
        (settingsLink ? (
          <IconButton asChild label={STRINGS.nav.settings} tone={hero ? 'onHero' : 'default'}>
            <Link to="/pengaturan">
              <HexagonIcon size={24} />
            </Link>
          </IconButton>
        ) : null)}
    </header>
  )
}

export function PageBody({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-[var(--page-x)] pb-6 sm:px-6">
      {children}
    </div>
  )
}

export function PageShell({
  title,
  description,
  action,
  tone = 'default',
  settingsLink = true,
  hero,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  tone?: 'default' | 'hero'
  settingsLink?: boolean
  hero?: ReactNode
  children: ReactNode
}) {
  if (tone !== 'hero') {
    return (
      <>
        <PageHeader
          title={title}
          description={description}
          action={action}
          settingsLink={settingsLink}
        />
        <PageBody>{children}</PageBody>
      </>
    )
  }
  return (
    <>
      <div className="hero-gradient relative pb-8">
        <PageHeader
          tone="hero"
          title={title}
          description={description}
          action={action}
          settingsLink={settingsLink}
        />
        {hero}
      </div>
      <PageBody>{children}</PageBody>
    </>
  )
}

export function PlaceholderNotice({ message }: { message: string }) {
  return (
    <div className="rounded-[var(--r-md)] border border-dashed p-6 text-sm text-text-muted">
      <p className="font-medium text-text-strong">{STRINGS.app.name}</p>
      <p className="mt-1">{message}</p>
    </div>
  )
}
