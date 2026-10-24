import { useMemo } from 'react'
import { Link } from 'react-router'
import {
  Banknote,
  CalendarCog,
  ChevronRight,
  ConciergeBell,
  ReceiptText,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react'
import { useMe, useSummary } from '~/api/generated/pet'
import { ApiError, NetworkError } from '~/api/mutator'
import { PageContainer } from '~/components/layout/page'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { HexagonIcon } from '~/components/ui/hexagon-icon'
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

export default function InsightsPage() {
  useThemeColor('#F5F7FA')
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
    <div className="min-h-dvh bg-bg-app">
      <PageContainer>
        {/* §6.2.1 Header — pt safe+22, tinggi 50 */}
        <header className="flex items-center justify-between gap-2 pt-[calc(env(safe-area-inset-top)+22px)]">
          <h1 className="text-page-title font-medium text-text-strong">{STRINGS.insights.title}</h1>
          <IconButton asChild label={STRINGS.insights.openSettings} tone="default" data-qa="header-icon">
            <Link to="/pengaturan">
              <HexagonIcon size={24} />
            </Link>
          </IconButton>
        </header>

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
            {/* §6.2.2 Kartu Smart Money Insight — tinggi 310, padding 16 */}
            <Card
              radius="xl"
              shadow="card"
              data-qa="insight-card"
              className="mt-6 flex h-[310px] flex-col p-4"
            >
              <div className="flex items-center gap-3">
                <IconCircle size={52} tone="primarySolid" icon={Banknote} />
                <span className="text-insight-label text-text-muted">{STRINGS.insights.label}</span>
              </div>
              <p className="mt-[18px] line-clamp-2 text-headline font-semibold text-text-strong">
                {headline}
              </p>
              <p className="mt-[18px] line-clamp-2 text-body-muted text-text-muted">{detail}</p>
              <div className="mt-auto pb-4">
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
                          <span className="block truncate text-caption text-text-muted">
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
