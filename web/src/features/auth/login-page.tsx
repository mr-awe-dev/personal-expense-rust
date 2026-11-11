import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { ArrowRight, Eye, EyeOff, Fingerprint, Lock, Mail } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import { AuthBrand } from '~/components/layout/auth-brand'
import { AuthField, AuthPanel } from '~/components/layout/auth-field'
import { AuthShell } from '~/components/layout/auth-shell'
import { Button } from '~/components/ui/button'
import { cn } from '~/lib/cn'
import { ApiError, NetworkError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'
import { useStatusBarStyle } from '~/lib/use-status-bar-style'
import { usePageBackground } from '~/lib/use-page-background'
import { useIsDark } from '~/lib/theme'
import { isPasskeyCancelled, isWebAuthnAvailable, passkeyErrorText } from '~/lib/webauthn'

const loginSchema = z.object({
  email: z.email('Email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
})

type LoginValues = z.infer<typeof loginSchema>

type LocationState = { from?: string } | null

export default function LoginPage() {
  const dark = useIsDark()
  // theme-color per tema: navbar browser ikut warna latar halaman.
  useThemeColor(dark ? '#081225' : '#F4F9FE')
  // Status bar iOS tembus penuh juga di mode terang (pita biru menemaninya).
  useStatusBarStyle('black-translucent')
  // Latar dokumen ikut gradasi halaman agar tidak ada pita polos saat toolbar iOS disembunyikan.
  usePageBackground('var(--login-bg)')
  const { status, login, loginWithPasskey } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [passkeyBusy, setPasskeyBusy] = useState(false)
  // 404 dari endpoint passkey berarti fitur nonaktif di server — tombol disembunyikan permanen.
  const [passkeyDisabled, setPasskeyDisabled] = useState(false)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  // Tombol "Masuk" menyala (gradasi + glow) hanya setelah kedua field terisi.
  // `useWatch` (bukan `watch()`) supaya aman di bawah React Compiler lint.
  const [emailValue, passwordValue] = useWatch({ control, name: ['email', 'password'] })
  const formReady = emailValue.trim().length > 0 && passwordValue.length > 0

  if (status === 'authenticated') {
    return <Navigate to={(location.state as LocationState)?.from ?? '/'} replace />
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await login(values)
      void navigate((location.state as LocationState)?.from ?? '/', { replace: true })
    } catch (error) {
      if (error instanceof ApiError) setFormError(error.message)
      else if (error instanceof NetworkError) setFormError(error.message)
      else setFormError(STRINGS.errors.unknown)
    }
  })

  const passkeyAvailable = isWebAuthnAvailable() && !passkeyDisabled

  const handlePasskey = async () => {
    setFormError(null)
    setPasskeyBusy(true)
    try {
      await loginWithPasskey()
      void navigate((location.state as LocationState)?.from ?? '/', { replace: true })
    } catch (error) {
      // Pembatalan prompt (Escape/tutup) bukan kesalahan — diam saja.
      if (isPasskeyCancelled(error)) return
      if (error instanceof ApiError && error.status === 404) setPasskeyDisabled(true)
      setFormError(passkeyErrorText(error))
    } finally {
      setPasskeyBusy(false)
    }
  }

  return (
    <AuthShell>
      <AuthBrand
        titleFirst={STRINGS.auth.titleFirst}
        titleAccent={STRINGS.auth.titleAccent}
        titleRest={STRINGS.auth.titleRest}
        subtitle={STRINGS.app.tagline}
      />

      <AuthPanel>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          <AuthField
            id="email"
            label={STRINGS.auth.email}
            icon={Mail}
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={STRINGS.auth.emailPlaceholder}
            error={errors.email?.message}
            {...register('email')}
          />

          <AuthField
            id="password"
            label={STRINGS.auth.password}
            icon={Lock}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder={STRINGS.auth.passwordPlaceholder}
            error={errors.password?.message}
            {...register('password')}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? STRINGS.auth.hidePassword : STRINGS.auth.showPassword}
                className="grid size-10 place-items-center rounded-full text-text-faint outline-none transition-colors duration-150 hover:text-text-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <Eye
                    key="on"
                    aria-hidden
                    strokeWidth={1.75}
                    className="size-5 animate-[auth-eye-swap_200ms_ease-out]"
                  />
                ) : (
                  <EyeOff
                    key="off"
                    aria-hidden
                    strokeWidth={1.75}
                    className="size-5 animate-[auth-eye-swap_200ms_ease-out]"
                  />
                )}
              </button>
            }
          />

          <Button
            type="submit"
            size="full"
            disabled={isSubmitting || !formReady}
            data-qa="login-submit"
            className={cn(
              'h-14 font-semibold transition-all duration-200 disabled:opacity-100',
              formReady
                ? 'login-cta text-white'
                : 'bg-[var(--login-cta-off-bg)] text-[var(--login-cta-off-text)] shadow-none',
            )}
          >
            {isSubmitting ? STRINGS.auth.submitting : STRINGS.auth.submit}
            <ArrowRight aria-hidden strokeWidth={2} className="size-5" />
          </Button>

          {/* Pesan error DI BAWAH tombol: pesan di atas tombol akan menggesernya
              saat muncul (fokus tombol ikut bergeser di bawah jari pengguna). */}
          <div aria-live="assertive">
            {formError ? (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </p>
            ) : null}
          </div>

          {passkeyAvailable ? (
            <div className="flex flex-col gap-3" data-qa="passkey-login">
              <div className="flex items-center gap-3 text-xs text-[var(--login-muted)]">
                <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
                <span>{STRINGS.auth.or}</span>
                <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
              </div>
              <Button
                type="button"
                variant="outline"
                size="full"
                data-qa="passkey-login-button"
                disabled={passkeyBusy || isSubmitting}
                onClick={() => void handlePasskey()}
                className="border-[var(--login-input-border)] bg-transparent text-[var(--login-foreground)] hover:bg-[var(--login-surface)]"
              >
                <Fingerprint aria-hidden strokeWidth={1.75} />
                {passkeyBusy ? STRINGS.auth.passkey.pending : STRINGS.auth.passkey.login}
              </Button>
            </div>
          ) : null}

          <div className="flex items-center gap-3">
            <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
            <Link
              to="/reset-password"
              className="rounded-full px-2 py-1 text-sm font-semibold text-[var(--login-link)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
            >
              {STRINGS.auth.forgotPassword}
            </Link>
            <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
          </div>
        </form>
      </AuthPanel>
    </AuthShell>
  )
}
