import { Wallet } from 'lucide-react'

/**
 * Identitas halaman autentikasi — ikon aplikasi, judul, subjudul, dan ilustrasi keuangan.
 *
 * Judul dirender sebagai satu blok dua baris ("Personal" / "Expense Tracker") dengan kata
 * "Expense" memakai warna aksen cyan. Accessible name tetap "Personal Expense Tracker" karena
 * seluruh potongan berada dalam satu `<h1>` yang dipisah spasi eksplisit (syarat e2e).
 *
 * Ilustrasi digambar sendiri sebagai SVG (dompet + struk + koin "Rp") — bukan salinan render
 * referensi, sesuai aturan repo.
 */

function AuthIllustration({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 220 200" data-qa="login-illustration" className={className}>
      <defs>
        <linearGradient id="auth-wallet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--login-accent)" />
          <stop offset="100%" stopColor="var(--login-accent-blue)" />
        </linearGradient>
        <linearGradient id="auth-coin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--login-accent)" />
          <stop offset="100%" stopColor="var(--login-accent-blue)" />
        </linearGradient>
      </defs>

      {/* Kilau */}
      <g stroke="var(--login-accent)" strokeWidth="4" strokeLinecap="round" opacity=".85">
        <path d="M168 18 L172 32" />
        <path d="M186 24 L182 38" />
        <path d="M152 26 L158 38" />
      </g>

      {/* Struk (kertas) di belakang dompet */}
      <g transform="rotate(-9 84 74)">
        <path
          d="M46 26 H118 V116 L107 108 L96 116 L85 108 L74 116 L63 108 L52 116 V26 Z"
          fill="var(--login-illustration-paper)"
        />
        <g stroke="var(--login-accent)" strokeWidth="4" strokeLinecap="round" opacity=".35">
          <path d="M60 46 H104" />
          <path d="M60 62 H104" />
          <path d="M60 78 H88" />
        </g>
      </g>

      {/* Dompet miring */}
      <g transform="rotate(-12 118 104)">
        <rect x="72" y="56" width="108" height="88" rx="20" fill="url(#auth-wallet)" />
        <path
          d="M72 104 H180 V124 A20 20 0 0 1 160 144 H92 A20 20 0 0 1 72 124 Z"
          fill="var(--login-accent-blue)"
          opacity=".55"
        />
        <circle cx="150" cy="112" r="11" fill="var(--login-illustration-paper)" opacity=".9" />
      </g>

      {/* Koin Rupiah */}
      <g>
        <circle cx="158" cy="146" r="36" fill="url(#auth-coin)" />
        <circle cx="158" cy="146" r="28" fill="none" stroke="var(--login-illustration-paper)" strokeWidth="2" opacity=".45" />
        <text
          x="158"
          y="156"
          textAnchor="middle"
          fontSize="26"
          fontWeight="700"
          fill="var(--login-accent-blue)"
        >
          Rp
        </text>
      </g>
    </svg>
  )
}

type AuthBrandProps = {
  titleFirst: string
  titleAccent: string
  titleRest: string
  subtitle: string
  illustration?: boolean
}

export function AuthBrand({
  titleFirst,
  titleAccent,
  titleRest,
  subtitle,
  illustration = true,
}: AuthBrandProps) {
  const hasSecondLine = Boolean(titleAccent || titleRest)

  return (
    <div data-qa="login-brand" className="login-rise flex flex-col items-start gap-7">
      <span className="grid size-[88px] place-items-center rounded-[24px] bg-[var(--login-icon-card)] shadow-[0_14px_38px_var(--login-icon-glow)]">
        <Wallet aria-hidden strokeWidth={1.75} className="size-11 text-primary-500" />
      </span>

      <div className="relative w-full">
        <div className="relative z-10 flex flex-col gap-2">
          <h1
            data-qa="login-title"
            className="text-[clamp(30px,8.4vw,44px)] font-bold leading-[1.08] tracking-[-0.02em] text-[var(--login-foreground)]"
          >
            <span className="block">{titleFirst}</span>{' '}
            {hasSecondLine ? (
              <span className="block">
                {titleAccent ? (
                  <span className="text-[var(--login-accent)]">{titleAccent}</span>
                ) : null}
                {titleAccent && titleRest ? ' ' : null}
                {titleRest}
              </span>
            ) : null}
          </h1>
          <p
            data-qa="login-subtitle"
            className="max-w-[13rem] text-[15px] leading-snug text-[var(--login-muted)] sm:max-w-[19rem]"
          >
            {subtitle}
          </p>
        </div>
        {illustration ? (
          <AuthIllustration className="pointer-events-none absolute -top-10 right-[-20px] z-0 hidden w-[142px] min-[360px]:block lg:static lg:mt-6 lg:right-0 lg:w-[220px]" />
        ) : null}
      </div>
    </div>
  )
}
