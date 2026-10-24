import { cn } from '~/lib/cn'

/** §11 Skeleton — bg --bg-muted, shimmer transform-only, reservasi tinggi. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton', className)} />
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3 rounded-[var(--r-lg)] bg-bg-surface p-4 shadow-soft', className)}>
      <Skeleton className="h-5 w-40 rounded-lg" />
      <Skeleton className="h-4 w-24 rounded-lg" />
      <Skeleton className="h-[72px] rounded-[var(--r-md)]" />
      <Skeleton className="h-[72px] rounded-[var(--r-md)]" />
    </div>
  )
}
