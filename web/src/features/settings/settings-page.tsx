import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import BackupSection from '~/features/settings/backup-section'
import ClosingSection from '~/features/settings/closing-section'
import OutboxSection from '~/features/settings/outbox-section'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { PageShell, PlaceholderNotice } from '~/components/layout/page'
import { STRINGS } from '~/lib/strings'

export default function SettingsPage() {
  const { user, logout: logoutSession } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const logoutMutation = useMutation({
    mutationFn: logoutSession,
    onSuccess: () => {
      void navigate('/masuk', { replace: true })
    },
    onError: () => setError(STRINGS.errors.unknown),
  })

  return (
    <PageShell title={STRINGS.settings.title}>
      <Card>
        <CardHeader>
          <CardTitle>Akun</CardTitle>
          <CardDescription>Profil yang sedang masuk.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-medium break-all">{user?.email ?? '-'}</dd>
            <dt className="text-muted-foreground">Nama</dt>
            <dd className="font-medium">{user?.displayName ?? '-'}</dd>
            <dt className="text-muted-foreground">Zona waktu</dt>
            <dd className="font-medium">{user?.timezone ?? '-'}</dd>
            <dt className="text-muted-foreground">Peran</dt>
            <dd className="font-medium">{user?.role ?? '-'}</dd>
          </dl>
        </CardContent>
      </Card>

      <div aria-live="assertive">
        {error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <Button
        variant="outline"
        onClick={() => logoutMutation.mutate()}
        disabled={logoutMutation.isPending}
      >
        <LogOut aria-hidden />
        {STRINGS.auth.logout}
      </Button>

      <PlaceholderNotice message={STRINGS.settings.profilePlaceholder} />
      <ClosingSection />
      <BackupSection />
      <OutboxSection />
    </PageShell>
  )
}