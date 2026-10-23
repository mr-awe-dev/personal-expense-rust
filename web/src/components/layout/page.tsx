import type { ReactNode } from 'react'
import { STRINGS } from '~/lib/strings'

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pt-6 pb-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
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
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <PageHeader title={title} description={description} action={action} />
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