import { Wallet } from 'lucide-react'

/**
 * Identitas halaman autentikasi — ikon aplikasi, judul, subjudul, dan ilustrasi.
 *
 * Judul dirender sebagai satu blok dua baris ("Personal" / "Expense Tracker") dengan kata
 * "Expense" diberi warna aksen. Accessible name tetap "Personal Expense Tracker" karena
 * seluruh potongan berada dalam satu `<h1>` yang dipisah spasi eksplisit (syarat e2e).
 *
 * Ilustrasi (kartu grafik + koin "Rp") digambar sendiri sebagai SVG — bukan salinan render
 * referensi — dan diletakkan di kanan judul, melayang di atas latar ombak.
 */

function AuthChartArt({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 220 200" data-qa="login-illustration" className={className}>
      <defs>
        <linearGradient id="auth-card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--primary-400)" />
          <stop offset="100%" stopColor="var(--primary-500)" />
        </linearGradient>
        <linearGradient id="auth-coin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--primary-300)" />
          <stop offset="100%" stopColor="var(--primary-500)" />
        </linearGradient>
      </defs>

      <g stroke="var(--primary-400)" strokeWidth="4" strokeLinecap="round">
        <path d="M164 20 L168 34" />
        <path d="M182 26 L178 40" />
        <path d="M148 28 L154 40" />
      </g>

      <g transform="rotate(-12 104 96)">
        <rect x="34" y="44" width="122" height="96" rx="18" fill="url(#auth-card)" />
        <rect x="50" y="106" width="18" height="22" rx="5" fill="var(--primary-100)" opacity=".9" />
        <rect x="78" y="86" width="18" height="42" rx="5" fill="var(--primary-100)" opacity=".75" />
        <rect x="106" y="66" width="18" height="62" rx="5" fill="var(--primary-100)" opacity=".6" />
        <rect x="50" y="60" width="72" height="5" rx="2.5" fill="var(--primary-100)" opacity=".45" />
      </g>

      <g>
        <circle cx="152" cy="140" r="36" fill="url(#auth-coin)" />
        <circle cx="152" cy="140" r="28" fill="none" stroke="var(--primary-100)" strokeWidth="2" opacity=".55" />
        <text
          x="152"
          y="150"
          textAnchor="middle"
          fontSize="26"
          fontWeight="700"
          fill="var(--primary-500)"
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
    <div data-qa="login-brand" className="flex flex-col items-start gap-7">
      <span className="grid size-[88px] place-items-center rounded-[24px] bg-[var(--login-icon-card)] shadow-[0_14px_38px_var(--login-icon-glow)]">
        <Wallet aria-hidden strokeWidth={1.75} className="size-11 text-primary-500" />
      </span>

      <div className="relative w-full">
        <div className="relative z-10 flex flex-col gap-2">
          <h1
            data-qa="login-title"
            className="text-[clamp(30px,8.4vw,44px)] font-bold leading-[1.08] tracking-[-0.02em] text-[var(--login-title)]"
          >
            <span className="block">{titleFirst}</span>{' '}
            {hasSecondLine ? (
              <span className="block">
                {titleAccent ? <span className="text-[var(--login-title-accent)]">{titleAccent}</span> : null}
                {titleAccent && titleRest ? ' ' : null}
                {titleRest}
              </span>
            ) : null}
          </h1>
          <p
            data-qa="login-subtitle"
            className="max-w-[13rem] text-[15px] leading-snug text-[var(--login-subtitle)] sm:max-w-[19rem]"
          >
            {subtitle}
          </p>
        </div>
        {illustration ? (
          <AuthChartArt className="pointer-events-none absolute -top-10 right-[-20px] z-0 hidden w-[142px] min-[360px]:block lg:static lg:mt-6 lg:right-0 lg:w-[220px]" />
        ) : null}
      </div>
    </div>
  )
}
