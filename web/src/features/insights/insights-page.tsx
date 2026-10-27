import { useMemo } from 'react'
import { Link } from 'react-router'
import {
  Banknote,
  CalendarCog,
  ChevronRight,
  ConciergeBell,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useMe, useSummary } from '~/api/generated/pet'
import { ApiError, NetworkError } from '~/api/mutator'
import { HeroHeader, HeroTitle } from '~/components/layout/hero-header'
import { PageContainer } from '~/components/layout/page'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { IconCircle } from '~/components/ui/icon-circle'
import { IconButton } from '~/components/ui/icon-button'
import { ErrorState } from '~/components/ui/states'
import { cn } from '~/lib/cn'
import { previousRange, resolveRange } from '~/lib/periods'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'
import {
  deriveInsight,
  deriveSuggestions,
  insightDetail,
  insightHeadline,
  type SuggestionIcon,
} from '~/features/insights/rules'

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

const SUGGESTION_ICONS: Record<SuggestionIcon, LucideIcon> = {
  calendar: CalendarCog,
  bag: ShoppingBag,
  bell: ConciergeBell,
  receipt: ReceiptText,
}

const PILL_TONES: Record<'red' | 'purple' | 'mint' | 'blue', string> = {
  red: 'bg-red-100 text-red-500',
  purple: 'bg-purple-100 text-purple-500',
  mint: 'bg-mint-100 text-mint-500',
  blue: 'bg-primary-100 text-primary-500',
}

export default function InsightsPage() {
  useThemeColor('#0DB1E8')
  const meQuery = useMe()
  const timezone = meQuery.data?.timezone ?? 'Asia/Jakarta'

  const range = useMemo(() => resolveRange('MONTH', timezone, '', ''), [timezone])
  const prev = useMemo(() => previousRange(range), [range])

  const curQuery = useSummary({ from: range.from, to: range.to })
  const prevQuery = useSummary(
    { from: prev.from, to: prev.to },
    { query: { enabled: Boolean(prev.from && prev.to) } },
  )

  const loading = curQuery.isPending
  const insight = useMemo(
    () => deriveInsight(curQuery.data, prevQuery.data),
    [curQuery.data, prevQuery.data],
  )
  const headline = insightHeadline(insight)
  const detail = insightDetail(curQuery.data, insight)
  const suggestions = useMemo(
    () => deriveSuggestions(curQuery.data, prevQuery.data, meQuery.data?.dailyLimit != null),
    [curQuery.data, prevQuery.data, meQuery.data?.dailyLimit],
  )

  return (
    <div className="relative min-h-dvh bg-bg-app">
      <div aria-hidden className="hero-gradient absolute inset-x-0 top-0 h-[300px]" />
      <div className="relative">
        <HeroHeader
          actions={
            <IconButton asChild label={STRINGS.nav.insights} tone="onHero" data-qa="header-icon">
              <Link to="/insights">
                <Sparkles aria-hidden strokeWidth={1.75} className="size-6" />
              </Link>
            </IconButton>
          }
        />
        <HeroTitle title={STRINGS.insights.title} subtitle={STRINGS.insights.heroSubtitle} />
      </div>

      <PageContainer className="relative flex flex-col gap-4 pb-6">
        <main>
        {curQuery.isError ? (
          <div className="mt-6">
            <ErrorState
              message={errorText(curQuery.error)}
              error={curQuery.error}
              onRetry={() => void curQuery.refetch()}
            />
          </div>
        ) : loading ? (
          <div className="mt-6 flex flex-col gap-3" aria-busy="true" aria-label={STRINGS.insights.loading}>
            <div className="skeleton h-[310px] rounded-[var(--r-xl)]" />
            <div className="skeleton h-[26px] w-40 rounded-lg" />
            <div className="flex flex-col gap-2">
              <div className="skeleton h-[84px] rounded-[var(--r-md)]" />
              <div className="skeleton h-[84px] rounded-[var(--r-md)]" />
            </div>
          </div>
        ) : (
          <>
            {/* Kartu Smart Money Insight — melayang di tepi hero (revisi UI 2026-10-27), h 310 */}
            <Card
              radius="xl"
              shadow="card"
              data-qa="insight-card"
              className="relative mt-6 flex h-[310px] flex-col overflow-hidden p-4"
            >
              <div className="flex items-center gap-3">
                <IconCircle size={52} tone="primarySolid" icon={Banknote} />
                <span className="flex-1 text-insight-label text-text-muted">{STRINGS.insights.label}</span>
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-100"
                >
                  <Sparkles strokeWidth={1.75} className="size-4 text-primary-500" />
                </span>
              </div>
              <p className="mt-[18px] line-clamp-2 text-headline font-semibold text-text-strong">
                {headline}
              </p>
              <p className="mt-[18px] line-clamp-2 text-body-muted text-text-muted">{detail}</p>
              <svg
                aria-hidden
                viewBox="0 0 180 130"
                className="pointer-events-none absolute bottom-0 right-0 h-[130px] w-[180px] text-primary-300"
              >
                <rect x="14" y="66" width="16" height="46" rx="4" className="fill-orange-100" />
                <rect x="44" y="52" width="16" height="60" rx="4" className="fill-primary-100" />
                <rect x="74" y="78" width="16" height="34" rx="4" className="fill-orange-100" />
                <rect x="104" y="40" width="16" height="72" rx="4" className="fill-primary-100" />
                <path
                  d="M8 96 C40 92 52 58 84 62 C112 66 128 30 172 22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <div className="relative z-10 mt-auto pb-4">
                <Button asChild variant="primary" size="inline" data-qa="view-details">
                  <Link to="/ringkasan">{STRINGS.insights.viewDetails}</Link>
                </Button>
              </div>
            </Card>

            {/* §6.2.3 AI Suggestions — judul → 16 → baris 84 gap 8 */}
            <section className="mt-7" aria-labelledby="suggestions-title">
              <h2 id="suggestions-title" className="text-section font-medium text-text-strong">
                {STRINGS.insights.suggestionsTitle}
              </h2>
              <ul className="mt-4 flex flex-col gap-2 md:grid md:grid-cols-2">
                {suggestions.map((suggestion) => {
                  const Icon = SUGGESTION_ICONS[suggestion.icon]
                  return (
                    <li key={suggestion.id}>
                      <Link
                        to={suggestion.to}
                        data-qa="suggestion-row"
                        className="flex h-[84px] items-center gap-3 rounded-[var(--r-md)] bg-bg-surface px-[15px] py-3 shadow-soft transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        <IconCircle size={40} tone={suggestion.tone} icon={Icon} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-row-title font-medium text-text-strong">
                            {suggestion.title}
                          </span>
                          <span
                            className={cn(
                              'mt-1 inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-caption font-medium',
                              PILL_TONES[suggestion.tone],
                            )}
                          >
                            {suggestion.subtitle}
                          </span>
                        </span>
                        <ChevronRight
                          aria-hidden
                          strokeWidth={1.75}
                          className={cn('size-5 shrink-0 text-text-muted')}
                        />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          </>
        )}
        </main>
      </PageContainer>

      <div className="h-8" />
    </div>
  )
}
