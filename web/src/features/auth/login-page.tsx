import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { Eye, EyeOff, Fingerprint, Lock, Mail, Wallet } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { ApiError, NetworkError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'
import { isPasskeyCancelled, isWebAuthnAvailable, passkeyErrorText } from '~/lib/webauthn'

const loginSchema = z.object({
  email: z.email('Email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
})

type LoginValues = z.infer<typeof loginSchema>

type LocationState = { from?: string } | null

export default function LoginPage() {
  useThemeColor('#0DB1E8')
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
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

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
    <div className="flex min-h-dvh flex-col bg-bg-app">
      {/* Hero biru bergradasi dengan tepi bawah melengkung (revisi UI 2026-10-27) */}
      <div className="relative isolate overflow-hidden login-hero-gradient">
        <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+56px)] pb-[104px] text-center">
          <span className="grid size-24 place-items-center rounded-full bg-white shadow-card">
            <Wallet aria-hidden strokeWidth={1.75} className="size-11 text-primary-500" />
          </span>
          <h1 className="mt-6 whitespace-nowrap text-[clamp(22px,7.3vw,34px)] font-semibold leading-tight tracking-[-0.01em] text-white">
            {STRINGS.app.name}
          </h1>
          <p className="mt-1 text-body-muted text-white/85">{STRINGS.app.tagline}</p>
        </div>
        <svg
          aria-hidden
          viewBox="0 0 390 56"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 z-0 block h-14 w-full fill-bg-app"
        >
          <path d="M0 56V6C110 44 280 44 390 6V56Z" />
        </svg>
      </div>

      <form
        onSubmit={onSubmit}
        noValidate
        className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-6 pb-6 pt-6"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{STRINGS.auth.email}</Label>
          <div className="relative">
            <Mail
              aria-hidden
              strokeWidth={1.75}
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
            />
            <Input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={STRINGS.auth.emailPlaceholder}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className="h-14 rounded-full bg-bg-surface pl-12 shadow-soft"
              {...register('email')}
            />
          </div>
          {errors.email ? (
            <p id="email-error" role="alert" className="text-xs text-destructive">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{STRINGS.auth.password}</Label>
          <div className="relative">
            <Lock
              aria-hidden
              strokeWidth={1.75}
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
            />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder={STRINGS.auth.passwordPlaceholder}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className="h-14 rounded-full bg-bg-surface pl-12 pr-12 shadow-soft"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? STRINGS.auth.hidePassword : STRINGS.auth.showPassword}
              className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-text-faint outline-none transition-colors hover:text-text-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? (
                <Eye aria-hidden strokeWidth={1.75} className="size-5" />
              ) : (
                <EyeOff aria-hidden strokeWidth={1.75} className="size-5" />
              )}
            </button>
          </div>
          {errors.password ? (
            <p id="password-error" role="alert" className="text-xs text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div aria-live="assertive" className="mt-1">
          {formError ? (
            <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {formError}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          size="full"
          disabled={isSubmitting}
          className="font-semibold shadow-[0_10px_24px_rgb(13_177_232/0.35)]"
        >
          {isSubmitting ? STRINGS.auth.submitting : STRINGS.auth.submit}
        </Button>

        {passkeyAvailable ? (
          <div className="flex flex-col gap-3" data-qa="passkey-login">
            <div className="flex items-center gap-3 text-xs text-text-muted">
              <span aria-hidden className="h-px flex-1 bg-border" />
              <span>{STRINGS.auth.or}</span>
              <span aria-hidden className="h-px flex-1 bg-border" />
            </div>
            <Button
              type="button"
              variant="outline"
              size="full"
              data-qa="passkey-login-button"
              disabled={passkeyBusy || isSubmitting}
              onClick={() => void handlePasskey()}
            >
              <Fingerprint aria-hidden strokeWidth={1.75} />
              {passkeyBusy ? STRINGS.auth.passkey.pending : STRINGS.auth.passkey.login}
            </Button>
          </div>
        ) : null}

        <p className="mt-4 text-center text-sm">
          <Link
            to="/reset-password"
            className="rounded-full px-2 py-1 font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
          >
            {STRINGS.auth.forgotPassword}
          </Link>
        </p>
      </form>
    </div>
  )
}
