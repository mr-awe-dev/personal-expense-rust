import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useNavigate } from 'react-router'
import { z } from 'zod'
import { Eye, EyeOff, KeyRound, Lock, Mail, Wallet } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { useToast } from '~/components/toast'
import { forgotPassword, resetPassword } from '~/api/generated/pet'
import { ApiError, NetworkError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'

const emailSchema = z.object({
  email: z.email('Email tidak valid'),
})

const resetSchema = z
  .object({
    code: z.string().trim().length(8, 'Kode pemulihan terdiri dari 8 digit'),
    newPassword: z.string().min(12, STRINGS.auth.passwordHint),
    confirmPassword: z.string().min(1, 'Ulangi password baru'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: STRINGS.auth.passwordMismatch,
    path: ['confirmPassword'],
  })

type EmailValues = z.infer<typeof emailSchema>
type ResetValues = z.infer<typeof resetSchema>

export default function ResetPasswordPage() {
  useThemeColor('#0DB1E8')
  const { status } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const emailForm = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '' },
  })

  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  })

  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }

  const sendCode = async (values: EmailValues) => {
    setFormError(null)
    try {
      await forgotPassword({ email: values.email.trim() })
      // Jawaban selalu generik (anti enumerasi email) — langkah 2 dibuka apa pun hasilnya.
      setSentEmail(values.email.trim())
      emailForm.reset({ email: values.email.trim() })
      setStep('reset')
    } catch (error) {
      if (error instanceof ApiError || error instanceof NetworkError) setFormError(error.message)
      else setFormError(STRINGS.errors.unknown)
    }
  }

  const resendCode = async () => {
    if (!sentEmail) return
    setFormError(null)
    try {
      await forgotPassword({ email: sentEmail })
      show(STRINGS.auth.resetResendSent, { variant: 'success' })
    } catch (error) {
      if (error instanceof ApiError || error instanceof NetworkError) setFormError(error.message)
      else setFormError(STRINGS.errors.unknown)
    }
  }

  const changeEmail = () => {
    setSentEmail(null)
    emailForm.reset({ email: emailForm.getValues('email') })
    setStep('email')
  }

  const onSubmit = resetForm.handleSubmit(async (values) => {
    setFormError(null)
    try {
      await resetPassword({
        email: sentEmail ?? '',
        code: values.code.trim(),
        newPassword: values.newPassword,
      })
      show(STRINGS.auth.resetSuccess, { variant: 'success' })
      void navigate('/masuk', { replace: true })
    } catch (error) {
      if (error instanceof ApiError || error instanceof NetworkError) setFormError(error.message)
      else setFormError(STRINGS.errors.unknown)
    }
  })

  return (
    <div className="flex min-h-dvh flex-col bg-bg-app">
      {/* Hero sama dengan halaman masuk; alur 2 langkah: kirim kode ke email → atur password baru */}
      <div className="relative isolate overflow-hidden login-hero-gradient">
        <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+56px)] pb-[104px] text-center">
          <span className="grid size-24 place-items-center rounded-full bg-white shadow-card">
            <Wallet aria-hidden strokeWidth={1.75} className="size-11 text-primary-500" />
          </span>
          <h1 className="mt-6 whitespace-nowrap text-[clamp(22px,7.3vw,34px)] font-semibold leading-tight tracking-[-0.01em] text-white">
            {STRINGS.auth.resetTitle}
          </h1>
          <p className="mt-1 text-body-muted text-white/85">{STRINGS.auth.resetSubtitle}</p>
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

      {step === 'email' ? (
        <form
          onSubmit={emailForm.handleSubmit(sendCode)}
          noValidate
          data-qa="reset-step-email"
          className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-6 pb-6 pt-6"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-email">{STRINGS.auth.email}</Label>
            <div className="relative">
              <Mail
                aria-hidden
                strokeWidth={1.75}
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
              />
              <Input
                id="reset-email"
                data-qa="reset-email"
                type="email"
                autoComplete="username"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={STRINGS.auth.emailPlaceholder}
                aria-invalid={emailForm.formState.errors.email ? true : undefined}
                aria-describedby={emailForm.formState.errors.email ? 'reset-email-error' : undefined}
                className="h-14 rounded-full bg-bg-surface pl-12 shadow-soft"
                {...emailForm.register('email')}
              />
            </div>
            {emailForm.formState.errors.email ? (
              <p id="reset-email-error" role="alert" className="text-xs text-destructive">
                {emailForm.formState.errors.email.message}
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
            data-qa="reset-send-button"
            disabled={emailForm.formState.isSubmitting}
            className="font-semibold shadow-[0_10px_24px_rgb(13_177_232/0.35)]"
          >
            {emailForm.formState.isSubmitting ? STRINGS.auth.resetSendSubmitting : STRINGS.auth.resetSendCode}
          </Button>

          <p className="mt-4 text-center text-sm">
            <Link
              to="/masuk"
              className="rounded-full px-2 py-1 font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
            >
              {STRINGS.auth.backToLogin}
            </Link>
          </p>
        </form>
      ) : (
        <form
          onSubmit={onSubmit}
          noValidate
          data-qa="reset-step-code"
          className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-6 pb-6 pt-6"
        >
          <p
            aria-live="polite"
            data-qa="reset-code-sent"
            className="rounded-lg bg-primary-500/10 p-3 text-sm text-text-muted"
          >
            {STRINGS.auth.resetCodeSent(sentEmail ?? '')}
          </p>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-code">{STRINGS.auth.resetCode}</Label>
            <div className="relative">
              <KeyRound
                aria-hidden
                strokeWidth={1.75}
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
              />
              <Input
                id="reset-code"
                data-qa="reset-code"
                autoComplete="one-time-code"
                inputMode="numeric"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={8}
                placeholder="12345678"
                aria-invalid={resetForm.formState.errors.code ? true : undefined}
                aria-describedby={resetForm.formState.errors.code ? 'reset-code-error' : undefined}
                className="h-14 rounded-full bg-bg-surface pl-12 tracking-[0.35em] shadow-soft"
                {...resetForm.register('code')}
              />
            </div>
            {resetForm.formState.errors.code ? (
              <p id="reset-code-error" role="alert" className="text-xs text-destructive">
                {resetForm.formState.errors.code.message}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              <button
                type="button"
                data-qa="reset-resend-button"
                onClick={() => void resendCode()}
                className="font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                {STRINGS.auth.resetResend}
              </button>
              <span aria-hidden> · </span>
              <button
                type="button"
                data-qa="reset-change-email"
                onClick={changeEmail}
                className="underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                {STRINGS.auth.resetUseOtherEmail}
              </button>
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-new-password">{STRINGS.auth.newPassword}</Label>
            <div className="relative">
              <Lock
                aria-hidden
                strokeWidth={1.75}
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
              />
              <Input
                id="reset-new-password"
                data-qa="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={STRINGS.auth.passwordPlaceholder}
                aria-invalid={resetForm.formState.errors.newPassword ? true : undefined}
                aria-describedby={
                  resetForm.formState.errors.newPassword
                    ? 'reset-new-password-error'
                    : undefined
                }
                className="h-14 rounded-full bg-bg-surface pl-12 pr-12 shadow-soft"
                {...resetForm.register('newPassword')}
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
            {resetForm.formState.errors.newPassword ? (
              <p id="reset-new-password-error" role="alert" className="text-xs text-destructive">
                {resetForm.formState.errors.newPassword.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-confirm-password">{STRINGS.auth.confirmPassword}</Label>
            <div className="relative">
              <Lock
                aria-hidden
                strokeWidth={1.75}
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
              />
              <Input
                id="reset-confirm-password"
                data-qa="reset-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={STRINGS.auth.confirmPassword}
                aria-invalid={resetForm.formState.errors.confirmPassword ? true : undefined}
                aria-describedby={
                  resetForm.formState.errors.confirmPassword
                    ? 'reset-confirm-password-error'
                    : undefined
                }
                className="h-14 rounded-full bg-bg-surface pl-12 shadow-soft"
                {...resetForm.register('confirmPassword')}
              />
            </div>
            {resetForm.formState.errors.confirmPassword ? (
              <p
                id="reset-confirm-password-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {resetForm.formState.errors.confirmPassword.message}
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
            data-qa="reset-submit-button"
            disabled={resetForm.formState.isSubmitting}
            className="font-semibold shadow-[0_10px_24px_rgb(13_177_232/0.35)]"
          >
            {resetForm.formState.isSubmitting ? STRINGS.auth.resetSubmitting : STRINGS.auth.resetSubmit}
          </Button>

          <p className="mt-4 text-center text-sm">
            <Link
              to="/masuk"
              className="rounded-full px-2 py-1 font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
            >
              {STRINGS.auth.backToLogin}
            </Link>
          </p>
        </form>
      )}
    </div>
  )
}
