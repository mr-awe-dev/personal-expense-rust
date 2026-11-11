import type { CSSProperties, ReactNode } from 'react'
import { AuthThemeToggle } from '~/components/layout/auth-theme-toggle'

/**
 * Kerangka halaman autentikasi (login & reset password) — desain premium fintech
 * (`docs/design/login-reference.png`).
 *
 * Latar full-bleed: gradien navy + bentuk ombak (gumpalan cyan kiri-atas, bentuk biru pekat
 * kanan-atas) + dua gelombang menyilang di bawah, semuanya dari token `--login-*` sehingga
 * mode terang/gelap cukup berganti token di `styles/index.css`.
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
      {/* Gumpalan cyan kiri-atas: busur dari (287,0) ke (0,219). */}
      <path d="M0 0 H287 C210 110 110 205 0 219 Z" fill="var(--login-wave-top)" />
      <defs>
        <linearGradient id="login-wave-deep-mobile" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--login-wave-top-deep)" />
          <stop offset="100%" stopColor="var(--login-wave-top-deep-dark)" />
        </linearGradient>
      </defs>
      {/* Bentuk biru pekat kanan-atas: busur yang sama (287,0)→(156,145) lalu turun ke tepi kanan. */}
      <path
        d="M287 0 H390 V331 C330 235 225 175 156 145 C204 106 248 55 287 0 Z"
        fill="url(#login-wave-deep-mobile)"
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
      <path d="M0 0 H640 C470 180 250 300 0 320 Z" fill="var(--login-wave-top)" />
      <path
        d="M640 0 H1120 V360 C900 300 640 240 350 220 C457 165 555 90 640 0 Z"
        fill="var(--login-wave-top-deep)"
      />
    </svg>
  )
}

/**
 * Dua gelombang menyilang di bagian bawah — mengikuti mockup: gelombang biru pekat meninggi
 * dari kiri ke kanan, gelombang biru terang merendah dari kiri, keduanya berpotongan ~58% lebar.
 *
 * Tingginya **tetap (px)**, bukan persentase: iOS mengubah tinggi viewport saat toolbar
 * browser muncul/hilang, dan wave ber-% ikut berubah ukuran (layer terlihat "gerak-gerak").
 */
function AuthBottomWaves() {
  return (
    <svg
      aria-hidden
      data-qa="login-waves-bottom"
      viewBox="0 0 390 200"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-[140px] w-full"
    >
      <path
        d="M0 106 C80 100 165 120 240 152 C300 176 348 190 390 195 V200 H0 Z"
        fill="var(--login-wave-bottom-a)"
      />
      <path
        d="M0 190 C100 184 190 158 265 120 C320 92 360 60 390 37 V200 H0 Z"
        fill="var(--login-wave-bottom-b)"
      />
    </svg>
  )
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div
      data-qa="login-shell"
      style={{ '--ring': 'var(--login-focus)' } as CSSProperties}
      // `svh` (bukan `dvh`): tinggi viewport iOS berubah saat toolbar browser muncul/hilang.
      // Dengan `dvh` isi yang ter-center ikut bergeser tiap toolbar berubah — layer terlihat
      // "loncat". `svh` konstan, jadi posisinya tidak pernah bergeser.
      className="relative isolate min-h-svh overflow-hidden bg-[var(--login-bg)]"
    >
      <div
        aria-hidden
        data-qa="login-backdrop"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div className="absolute inset-0 h-full w-full">
          <AuthTopWavesMobile />
          <AuthTopWavesDesktop />
          <AuthBottomWaves />
        </div>
      </div>
      {/* Pita di belakang status bar iOS — hanya di mode terang (mode gelap: ombak sudah gelap). */}
      <div
        aria-hidden
        data-qa="login-status-band"
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[env(safe-area-inset-top)] bg-[image:var(--login-status-band)]"
      />
      {/* Pengalih tema — di pojok kanan atas, di atas ombak. */}
      <div className="absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] z-20 sm:right-6">
        <AuthThemeToggle />
      </div>
      <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-[1120px] flex-col justify-center gap-8 px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+76px)] sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:pt-[calc(env(safe-area-inset-top)+40px)]">
        {children}
      </div>
    </div>
  )
}
