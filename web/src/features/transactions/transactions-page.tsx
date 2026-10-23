import { PageShell, PlaceholderNotice } from '~/components/layout/page'
import { STRINGS } from '~/lib/strings'

export default function TransactionsPage() {
  return (
    <PageShell title={STRINGS.transactions.title}>
      <PlaceholderNotice message={STRINGS.transactions.placeholder} />
    </PageShell>
  )
}