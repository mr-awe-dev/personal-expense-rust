import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useNavigate } from 'react-router'
import { z } from 'zod'
import { KeyRound } from 'lucide-react'
import { useAuth } from '~/features/auth/auth-provider'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { useToast } from '~/components/toast'
import { resetPassword } from '~/api/generated/pet'
import { ApiError, NetworkError } from '~/api/mutator'
import { STRINGS } from '~/lib/strings'

const resetSchema = z
  .object({
    email: z.email('Email tidak valid'),
    code: z.string().min(1, 'Kode pemulihan wajib diisi'),
    newPassword: z.string().min(12, STRINGS.auth.passwordHint),
    confirmPassword: z.string().min(1, 'Ulangi password baru'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: STRINGS.auth.passwordMismatch,
    path: ['confirmPassword'],
  })

type ResetValues = z.infer<typeof resetSchema>

export default function ResetPasswordPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '', code: '', newPassword: '', confirmPassword: '' },
  })

  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await resetPassword({
        email: values.email.trim(),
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
    <div className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <KeyRound aria-hidden className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold">{STRINGS.auth.resetTitle}</h1>
            <p className="text-sm text-muted-foreground">{STRINGS.auth.resetSubtitle}</p>
          </div>
        </div>

        <p className="mb-2 text-xs text-muted-foreground">{STRINGS.auth.resetHowTo}</p>
        <code className="mb-6 block overflow-x-auto rounded-lg bg-muted p-3 text-xs">
          {STRINGS.auth.resetCliCommand}
        </code>

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-email">{STRINGS.auth.email}</Label>
            <Input
              id="reset-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'reset-email-error' : undefined}
              {...register('email')}
            />
            {errors.email ? (
              <p id="reset-email-error" role="alert" className="text-xs text-destructive">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-code">{STRINGS.auth.resetCode}</Label>
            <Input
              id="reset-code"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? 'reset-code-error' : undefined}
              {...register('code')}
            />
            {errors.code ? (
              <p id="reset-code-error" role="alert" className="text-xs text-destructive">
                {errors.code.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-new-password">{STRINGS.auth.newPassword}</Label>
            <Input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby={errors.newPassword ? 'reset-new-password-error' : undefined}
              {...register('newPassword')}
            />
            {errors.newPassword ? (
              <p id="reset-new-password-error" role="alert" className="text-xs text-destructive">
                {errors.newPassword.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-confirm-password">{STRINGS.auth.confirmPassword}</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={
                errors.confirmPassword ? 'reset-confirm-password-error' : undefined
              }
              {...register('confirmPassword')}
            />
            {errors.confirmPassword ? (
              <p
                id="reset-confirm-password-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>

          <div aria-live="assertive">
            {formError ? (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </p>
            ) : null}
          </div>

          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? STRINGS.auth.resetSubmitting : STRINGS.auth.resetSubmit}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link to="/masuk" className="text-primary-500 underline-offset-4 hover:underline">
            {STRINGS.auth.backToLogin}
          </Link>
        </p>
      </div>
    </div>
  )
}
