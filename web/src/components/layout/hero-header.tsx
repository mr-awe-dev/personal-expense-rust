import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useMe } from '~/api/generated/pet'
import { initialsOf } from '~/lib/category-icon'
import { STRINGS } from '~/lib/strings'

/**
 * Header hero biru (revisi UI 2026-10-27): nama pengguna kiri, aksi tengah-kanan (50px),
 * avatar → Pengaturan. Dipakai Transaksi & AI Insights; Hari Ini mempertahankan versinya
 * sendiri (punya sapaan tambahan di bawahnya).
 */
export function HeroHeader({ actions }: { actions?: ReactNode }) {
  const meQuery = useMe()
  const displayName = meQuery.data?.displayName?.trim() ?? ''

  return (
    <header
      data-qa="page-container"
      className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-2 px-[var(--page-x)] pt-[calc(env(safe-area-inset-top)+22px)] sm:px-6"
    >
      <p className="min-w-0 truncate text-page-title font-medium text-white">
        {displayName || STRINGS.app.name}
      </p>
      <div className="flex items-center gap-2">
        {actions}
        <Link
          to="/pengaturan"
          aria-label={STRINGS.nav.settings}
          className="grid size-[50px] shrink-0 place-items-center rounded-full border-2 border-white bg-primary-400 text-base font-semibold text-white shadow-card transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {initialsOf(meQuery.data?.displayName, meQuery.data?.email)}
        </Link>
      </div>
    </header>
  )
}

/** Judul besar putih + subtitle di dalam hero (gaya kartu sapaan Hari Ini). */
export function HeroTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-[var(--page-x)] pt-7 sm:px-6">
      <h1 className="text-display font-semibold text-white">{title}</h1>
      {subtitle ? <p className="mt-1 text-hero-sub text-white/85">{subtitle}</p> : null}
    </div>
  )
}

/** Awan dekoratif dasar hero (gaya langit Goals) — tempel di hero `relative overflow-hidden`. */
export function HeroClouds() {
  return (
    <svg
      aria-hidden
      className="absolute inset-x-0 bottom-0 h-24 w-full"
      preserveAspectRatio="none"
      viewBox="0 0 390 96"
    >
      <ellipse cx="40" cy="96" rx="120" ry="46" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".28" />
      <ellipse cx="352" cy="100" rx="130" ry="52" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".22" />
      <ellipse cx="196" cy="112" rx="180" ry="56" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".16" />
    </svg>
  )
}
