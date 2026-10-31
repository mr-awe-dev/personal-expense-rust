import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { ChevronRight, LogOut, Tags } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import BackupSection from '~/features/settings/backup-section'
import ClosingSection from '~/features/settings/closing-section'
import OutboxSection from '~/features/settings/outbox-section'
import PasskeySection from '~/features/settings/passkey-section'
import ThemeSection from '~/features/settings/theme-section'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { useToast } from '~/components/toast'
import { updateMe } from '~/api/generated/pet'
import { PageShell, PlaceholderNotice } from '~/components/layout/page'
import { STRINGS } from '~/lib/strings'

export default function SettingsPage() {
  const { user, logout: logoutSession, refresh } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const [error, setError] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState<string | null>(null)

  const nameValue = nameDraft ?? user?.displayName ?? ''
  const nameDirty = nameDraft !== null && nameDraft.trim() !== (user?.displayName ?? '').trim()

  const nameMutation = useMutation({
    mutationFn: () => updateMe({ displayName: nameValue.trim() }),
    onSuccess: async () => {
      setNameDraft(null)
      setError(null)
      await refresh()
      show(STRINGS.settings.nameSaved, { variant: 'success' })
    },
    onError: () => setError(STRINGS.errors.unknown),
  })

  const logoutMutation = useMutation({
    mutationFn: logoutSession,
    onSuccess: () => {
      void navigate('/masuk', { replace: true })
    },
    onError: () => setError(STRINGS.errors.unknown),
  })

  return (
    <PageShell title={STRINGS.settings.title} settingsLink={false}>
      <Card radius="lg">
        <CardHeader>
          <CardTitle>Data master</CardTitle>
          <CardDescription>Kelola kategori pengeluaran dan sumber pemasukan.</CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <Link
            to="/kategori"
            className="flex items-center gap-3 rounded-[var(--r-md)] bg-bg-muted px-3.5 py-3 text-row-title font-medium text-text-strong transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Tags aria-hidden strokeWidth={1.75} className="size-5 text-primary-500" />
            <span className="flex-1">{STRINGS.categories.title}</span>
            <ChevronRight aria-hidden className="size-5 text-text-muted" />
          </Link>
        </CardContent>
      </Card>

      <ThemeSection />

      <Card radius="lg">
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

          <form
            className="mt-4 flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (nameDirty && !nameMutation.isPending) nameMutation.mutate()
            }}
          >
            <Label htmlFor="display-name">{STRINGS.settings.displayNameLabel}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="display-name"
                value={nameValue}
                maxLength={80}
                autoComplete="name"
                disabled={nameMutation.isPending}
                onChange={(event) => setNameDraft(event.target.value)}
                className="h-9"
              />
              <Button type="submit" size="sm" variant="outline" disabled={!nameDirty || nameMutation.isPending}>
                {STRINGS.common.save}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{STRINGS.settings.displayNameHint}</p>
          </form>
        </CardContent>
      </Card>

      <PasskeySection />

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