import { PageShell, PlaceholderNotice } from '~/components/layout/page'
import { STRINGS } from '~/lib/strings'

export default function SummaryPage() {
  return (
    <PageShell title={STRINGS.summary.title}>
      <PlaceholderNotice message={STRINGS.summary.placeholder} />
    </PageShell>
  )
}