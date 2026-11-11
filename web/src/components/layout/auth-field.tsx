import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '~/lib/cn'

/**
 * Field formulir halaman autentikasi — label berikon di atas input.
 *
 * Ikon email/kunci duduk SEBAGIAN label (bukan di dalam input) mengikuti referensi
 * `docs/design/login-reference.png`. Sisa props diteruskan ke `<input>` agar bisa dipakai
 * langsung dengan `register()` react-hook-form.
 */

type AuthFieldProps = ComponentProps<'input'> & {
  id: string
  label: string
  icon: LucideIcon
  error?: string
  trailing?: ReactNode
}

export function AuthField({
  id,
  label,
  icon: Icon,
  error,
  trailing,
  className,
  ...inputProps
}: AuthFieldProps) {
  return (
    <div data-qa="login-field" className="flex flex-col">
      <label
        htmlFor={id}
        className="flex items-center gap-2 text-[15px] font-medium text-[var(--login-foreground)]"
      >
        <Icon aria-hidden strokeWidth={1.75} className="size-[18px]" />
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          data-qa="login-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            'h-14 w-full rounded-full border px-5 text-base outline-none transition-colors duration-200 login-field focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-red-500',
            // Ruang untuk tombol tambahan (mis. tombol mata) supaya teks tidak tertutupi.
            trailing && 'pr-14',
            className,
          )}
          {...inputProps}
        />
        {trailing ? (
          <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</span>
        ) : null}
      </div>
      {/* Slot error selalu selebar 1rem: pesan error muncul tanpa menggeser isi form
          (tombol submit tidak boleh melorot saat validasi gagal). */}
      <div aria-live="assertive" className="h-4">
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Permukaan form — kaca halus di mode gelap (transparan + blur + border tipis), kartu putih
 * di mode terang. Bukan kartu keras: referensinya form melayang di atas latar.
 */
export function AuthPanel({ children }: { children: ReactNode }) {
  return (
    <div
      data-qa="login-panel"
      className="login-fade login-rise-delay w-full max-w-[420px] justify-self-center rounded-[28px] border border-[var(--login-panel-border)] bg-[var(--login-panel-bg)] p-6 shadow-[var(--login-panel-shadow)] backdrop-blur-xl sm:p-8"
    >
      {children}
    </div>
  )
}
