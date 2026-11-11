import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useNavigate } from 'react-router'
import { z } from 'zod'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import { AuthBrand } from '~/components/layout/auth-brand'
import { AuthField, AuthPanel } from '~/components/layout/auth-field'
import { AuthShell } from '~/components/layout/auth-shell'
import { Button } from '~/components/ui/button'
import { useToast } from '~/components/toast'
import { forgotPassword, resetPassword } from '~/api/generated/pet'
import { ApiError, NetworkError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'
import { useStatusBarStyle } from '~/lib/use-status-bar-style'
import { usePageBackground } from '~/lib/use-page-background'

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
  // Sama seperti halaman masuk: status bar iOS tembus penuh.
  useStatusBarStyle('black-translucent')
  // Latar dokumen ikut gradasi halaman (sama seperti halaman masuk).
  usePageBackground('var(--login-bg)')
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
    <AuthShell>
      <AuthBrand
        titleFirst={STRINGS.auth.resetTitle}
        titleAccent=""
        titleRest=""
        subtitle={STRINGS.auth.resetSubtitle}
        illustration={false}
      />

      <AuthPanel>
        {step === 'email' ? (
          <form
            onSubmit={emailForm.handleSubmit(sendCode)}
            noValidate
            data-qa="reset-step-email"
            className="flex flex-col gap-3"
          >
            <AuthField
              id="reset-email"
              label={STRINGS.auth.email}
              icon={Mail}
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={STRINGS.auth.emailPlaceholder}
              error={emailForm.formState.errors.email?.message}
              {...emailForm.register('email')}
            />

            <Button
              type="submit"
              size="full"
              data-qa="reset-send-button"
              disabled={emailForm.formState.isSubmitting}
              className="login-cta h-14 font-semibold text-white"
            >
              {emailForm.formState.isSubmitting
                ? STRINGS.auth.resetSendSubmitting
                : STRINGS.auth.resetSendCode}
              <ArrowRight aria-hidden strokeWidth={2} className="size-5" />
            </Button>

            {/* Pesan error di bawah tombol agar tombol tidak bergeser saat muncul. */}
            <div aria-live="assertive">
              {formError ? (
                <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
              <Link
                to="/masuk"
                className="rounded-full px-2 py-1 text-sm font-semibold text-[var(--login-link)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {STRINGS.auth.backToLogin}
              </Link>
              <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
            </div>
          </form>
        ) : (
          <form
            onSubmit={onSubmit}
            noValidate
            data-qa="reset-step-code"
            className="flex flex-col gap-3"
          >
            <p
              aria-live="polite"
              data-qa="reset-code-sent"
              className="rounded-lg bg-[var(--login-input-bg)] p-3 text-sm text-[var(--login-muted)]"
            >
              {STRINGS.auth.resetCodeSent(sentEmail ?? '')}
            </p>

            <AuthField
              id="reset-code"
              label={STRINGS.auth.resetCode}
              icon={KeyRound}
              autoComplete="one-time-code"
              inputMode="numeric"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={8}
              placeholder="12345678"
              className="tracking-[0.35em]"
              error={resetForm.formState.errors.code?.message}
              {...resetForm.register('code')}
            />

            <div className="-mt-2 flex items-center gap-3 text-xs text-[var(--login-muted)]">
              <button
                type="button"
                data-qa="reset-resend-button"
                onClick={() => void resendCode()}
                className="font-semibold text-[var(--login-link)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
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
            </div>

            <AuthField
              id="reset-new-password"
              label={STRINGS.auth.newPassword}
              icon={Lock}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={STRINGS.auth.passwordPlaceholder}
              error={resetForm.formState.errors.newPassword?.message}
              {...resetForm.register('newPassword')}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? STRINGS.auth.hidePassword : STRINGS.auth.showPassword}
                  className="grid size-10 place-items-center rounded-full text-text-faint outline-none transition-colors hover:text-text-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <Eye aria-hidden strokeWidth={1.75} className="size-5" />
                  ) : (
                    <EyeOff aria-hidden strokeWidth={1.75} className="size-5" />
                  )}
                </button>
              }
            />

            <AuthField
              id="reset-confirm-password"
              label={STRINGS.auth.confirmPassword}
              icon={Lock}
              type="password"
              autoComplete="new-password"
              placeholder={STRINGS.auth.confirmPassword}
              error={resetForm.formState.errors.confirmPassword?.message}
              {...resetForm.register('confirmPassword')}
            />

            <Button
              type="submit"
              size="full"
              data-qa="reset-submit-button"
              disabled={resetForm.formState.isSubmitting}
              className="login-cta h-14 font-semibold text-white"
            >
              {resetForm.formState.isSubmitting
                ? STRINGS.auth.resetSubmitting
                : STRINGS.auth.resetSubmit}
              <ArrowRight aria-hidden strokeWidth={2} className="size-5" />
            </Button>

            {/* Pesan error di bawah tombol agar tombol tidak bergeser saat muncul. */}
            <div aria-live="assertive">
              {formError ? (
                <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
              <Link
                to="/masuk"
                className="rounded-full px-2 py-1 text-sm font-semibold text-[var(--login-link)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                {STRINGS.auth.backToLogin}
              </Link>
              <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
            </div>
          </form>
        )}
      </AuthPanel>
    </AuthShell>
  )
}
