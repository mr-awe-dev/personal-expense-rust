import { PageShell, PlaceholderNotice } from '~/components/layout/page'
import { STRINGS } from '~/lib/strings'

export default function TodayPage() {
  return (
    <PageShell title={STRINGS.today.title}>
      <PlaceholderNotice message={STRINGS.today.placeholder} />
    </PageShell>
  )
}