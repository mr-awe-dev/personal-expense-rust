import { Link } from 'react-router'
import { Button } from '~/components/ui/button'
import { STRINGS } from '~/lib/strings'

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-4xl font-semibold">404</p>
      <p className="text-sm text-muted-foreground">Halaman yang kamu cari tidak ditemukan.</p>
      <Button asChild variant="outline">
        <Link to="/">{STRINGS.nav.today}</Link>
      </Button>
    </div>
  )
}