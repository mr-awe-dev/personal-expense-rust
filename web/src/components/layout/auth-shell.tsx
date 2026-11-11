import type { ReactNode } from 'react'

/**
 * Kerangka halaman autentikasi (login & reset password) — revisi 2026-11-11.
 *
 * Latar full-bleed: gradien dasar + satu ombak lebar di atas (biru terang → biru pekat,
 * transisi lewat gradasi sehingga batasnya mulus) + dua gelombang menyilang di bawah.
 * Semua warna dari token `--login-*` sehingga mode terang/gelap cukup berganti token di
 * `styles/index.css`.
 *
 * Layout: satu kolom di mobile, dua kolom (identitas | form) mulai 1024 px.
 */

/** Ombak atas untuk layar sempit — proporsi mengikuti lebar 390 px. */
function AuthTopWavesMobile() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 390 380"
      preserveAspectRatio="none"
      className="absolute inset-x-0 top-0 h-[380px] w-full lg:hidden"
    >
      <defs>
        <linearGradient id="login-wave-mobile" x1="0" y1="0" x2="1" y2="0.45">
          <stop offset="0%" stopColor="var(--login-wave-top)" />
          <stop offset="42%" stopColor="var(--login-wave-top)" />
          <stop offset="58%" stopColor="var(--login-wave-top-deep)" />
          <stop offset="100%" stopColor="var(--login-wave-top-deep)" />
        </linearGradient>
      </defs>
      <path
        d="M0 0 H390 V250 C330 258 285 220 250 165 C210 140 120 130 0 128 Z"
        fill="url(#login-wave-mobile)"
      />
    </svg>
  )
}

/** Ombak atas untuk layar lebar — posisi ikon tetap berada di atas gumpalan biru. */
function AuthTopWavesDesktop() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1120 420"
      preserveAspectRatio="none"
      className="absolute inset-x-0 top-0 hidden h-[420px] w-full lg:block"
    >
      <defs>
        <linearGradient id="login-wave-desktop" x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0%" stopColor="var(--login-wave-top)" />
          <stop offset="42%" stopColor="var(--login-wave-top)" />
          <stop offset="58%" stopColor="var(--login-wave-top-deep)" />
          <stop offset="100%" stopColor="var(--login-wave-top-deep)" />
        </linearGradient>
      </defs>
      <path
        d="M0 0 H1120 V260 C900 268 720 210 560 160 C400 120 160 112 0 112 Z"
        fill="url(#login-wave-desktop)"
      />
    </svg>
  )
}

/** Dua gelombang menyilang di bagian bawah halaman. */
function AuthBottomWaves() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 390 200"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-[18%] w-full"
    >
      <path
        d="M0 150 C90 108 168 162 252 126 C318 98 364 114 390 106 V200 H0 Z"
        fill="var(--login-wave-bottom-a)"
      />
      <path
        d="M0 114 C104 162 206 114 300 152 C348 172 374 176 390 170 V200 H0 Z"
        fill="var(--login-wave-bottom-b)"
      />
    </svg>
  )
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-[var(--login-bg)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        <AuthTopWavesMobile />
        <AuthTopWavesDesktop />
        <AuthBottomWaves />
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col justify-center gap-8 px-5 pb-12 pt-[calc(env(safe-area-inset-top)+60px)] sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:pt-[calc(env(safe-area-inset-top)+40px)]">
        {children}
      </div>
    </div>
  )
}
