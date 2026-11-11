import type { ReactNode } from 'react'

/**
 * Kerangka halaman autentikasi (login & reset password) — revisi 2026-11-11.
 *
 * Latar full-bleed: gradien dasar + ombak atas (gumpalan cyan kiri-atas + bentuk biru pekat
 * kanan-atas, dua bentuk dengan busur tegas) + dua gelombang menyilang di bawah.
 * Semua warna dari token `--login-*` sehingga mode terang/gelap cukup berganti token di
 * `styles/index.css`.
 *
 * Layout: satu kolom di mobile, dua kolom (identitas | form) mulai 1024 px.
 */

/**
 * Ombak atas untuk layar sempit — mengikuti mockup `docs/revisi-tampilan-login.png`:
 * gumpalan cyan di kiri-atas (busur dari tepi atas ke tepi kiri) dan bentuk biru pekat
 * berupa "lens" di kanan-atas yang memakai busur yang sama lalu turun ke tepi kanan.
 * Dua bentuk, bukan pita gradien — batasnya tegas seperti di mockup.
 */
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
      {/* Bentuk biru pekat kanan-atas: busur yang sama (287,0)→(156,145) lalu turun ke tepi kanan. */}
      <defs>
        <linearGradient id="login-wave-deep-mobile" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--login-wave-top-deep)" />
          <stop offset="100%" stopColor="var(--login-wave-top-deep-dark)" />
        </linearGradient>
      </defs>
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
 */
function AuthBottomWaves() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 390 200"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-[20%] w-full"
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
      className="relative isolate min-h-dvh overflow-hidden bg-[var(--login-bg)]"
    >
      <div aria-hidden data-qa="login-backdrop" className="pointer-events-none absolute inset-0 z-0">
        <AuthTopWavesMobile />
        <AuthTopWavesDesktop />
        <AuthBottomWaves />
      </div>
      {/* Pita di belakang status bar iOS — hanya di mode terang (mode gelap: ombak sudah gelap). */}
      <div
        aria-hidden
        data-qa="login-status-band"
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[env(safe-area-inset-top)] bg-[image:var(--login-status-band)]"
      />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col justify-center gap-8 px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+76px)] sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:pt-[calc(env(safe-area-inset-top)+40px)]">
        {children}
      </div>
    </div>
  )
}
