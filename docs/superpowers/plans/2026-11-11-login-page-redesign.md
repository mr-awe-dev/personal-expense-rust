# Revisi Halaman Masuk (Login) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti halaman `/masuk` dengan tampilan yang mengikuti referensi `docs/revisi-tampilan-login.png` (mode gelap, mobile) — latar bergelombang, ikon kartu, judul dua baris, form pill — plus mode terang dan layout responsif.

**Architecture:** Semua warna lewat token CSS baru `--login-*` (`:root` = terang, `.dark` = gelap), sehingga SVG gelombang dan komponen cukup填空. Tiga komponen baru di `web/src/components/layout/`:
`auth-shell.tsx` (kerangka halaman + latar gelombang), `auth-brand.tsx` (ikon + judul + subjudul + ilustrasi SVG), `auth-field.tsx` (label + ikon + input pill + pesan error).
Halaman `login-page.tsx` dan `reset-password-page.tsx` memakai komponen yang sama; isi/teks tetap dari `STRINGS`.

**Tech Stack:** React 19 + Vite 8 + Tailwind v4 (token CSS), lucide-react (ikon), react-hook-form + zod (form), Playwright (QA visual).

**Spec:** `docs/superpowers/specs/2026-11-11-login-page-redesign-design.md`

## Global Constraints

- **Token saja**: komponen TIDAK boleh berisi hex literal. Semua warna lewat `var(--login-*)`.
- **Copy bahasa Indonesia**; identifier bahasa Inggris. Semua string UI baru di `web/src/lib/strings.ts`.
- **Konvensi web**: 2 space, tanpa titik koma, single quote, `import type` wajib, tanpa floating promise (`void fn()`).
- **Preservasi aksesibilitas e2e**: `<h1>` pada `/masuk` harus punya accessible name persis `Personal Expense Tracker`; label form persis `Email` dan `Password`; tombol submit punya accessible name persis `Masuk` (ikon panah `aria-hidden`).
- **Nol overflow horizontal** pada 320–1440 px.
- **Lebar desktop**: container max 1120 px terpusat (selaras halaman lain).
- **Dokumen**: `pnpm` TIDAK bisa dipakai di mesin ini (corepack hang). Gunakan `npm --prefix web run <script>` dan `web\node_modules\.bin\playwright.cmd`.
- **Token baru** (nilai final, disalin dari spec §6.2):

| Token | Terang (`:root`) | Gelap (`.dark`) |
|---|---|---|
| `--login-bg` | `linear-gradient(180deg, #f4f9fe 0%, #e6f3fc 55%, #dceefc 100%)` | `linear-gradient(180deg, #081225 0%, #0a1428 45%, #0d1f3d 100%)` |
| `--login-wave-top` | `#c6e8fb` | `#1fb6e8` |
| `--login-wave-top-deep` | `#a5d9f6` | `#0e7fb8` |
| `--login-wave-bottom-a` | `#9fd8f7` | `#1b6fd4` |
| `--login-wave-bottom-b` | `#c9e9fb` | `#0d8ad6` |
| `--login-title` | `#0f172a` | `#ffffff` |
| `--login-title-accent` | `#0db1e8` | `#22c8f5` |
| `--login-subtitle` | `#5b6b80` | `#9fb3c8` |
| `--login-label` | `#0f172a` | `#ffffff` |
| `--login-input-bg` | `#ffffff` | `#16233f` |
| `--login-input-border` | `#e3ebf3` | `#1f3352` |
| `--login-placeholder` | `#94a3b8` | `#7c8ba3` |
| `--login-panel-bg` | `#ffffff` | `#111d33` |
| `--login-panel-border` | `#e3ebf3` | `#1f3352` |
| `--login-divider` | `#d8e3ec` | `#24406b` |
| `--login-link` | `#0db1e8` | `#22c8f5` |
| `--login-icon-card` | `#ffffff` | `#ffffff` |
| `--login-icon-glow` | `rgb(13 177 232 / 0.35)` | `rgb(34 200 245 / 0.45)` |

## Review Focus

Lima kondisi yang paling mungkin menggigit pengguna dan wajib punya tes:
1. **Mode terang di HP** — kontras teks navy di atas langit pucat harus tetap terbaca (subtitle & placeholder).
2. **Layar sangat sempit (320 px)** — judul "Personal Expense Tracker" dua baris + "Expense Tracker" tidak boleh meluber atau terpotong.
3. **Mode gelap tanpa `localStorage`** — default `system`; halaman harus tetap benar saat `prefers-color-scheme: dark`.
4. **Passkey aktif** (WebAuthn tersedia) — tombol "Masuk dengan passkey" tidak boleh bentrok dengan accessible name tombol "Masuk" (e2e `getByRole('button', { name: 'Masuk' })` akan error strict-mode bila dua tombol cocok).
5. **Error validasi / error server** — pesan error harus tetap terbaca di atas latar gelap (warna `destructive` di token gelap) dan tidak menggeser tombol submit.

## File Structure

| File | Tanggung jawab |
|---|---|
| `web/src/styles/index.css` | Token `--login-*` (terang + gelap) + `@utility login-*` |
| `web/src/components/layout/auth-shell.tsx` (baru) | `AuthShell` (kerangka responsif + latar gelombang), `AuthBackdrop` (SVG gelombang) |
| `web/src/components/layout/auth-brand.tsx` (baru) | `AuthBrand` (ikon kartu + judul + subjudul), `AuthChartArt` (ilustrasi SVG) |
| `web/src/components/layout/auth-field.tsx` (baru) | `AuthField` (label + ikon + input + error), `AuthPanel` (kartu form) |
| `web/src/features/auth/login-page.tsx` | Susunan halaman `/masuk` memakai komponen baru |
| `web/src/features/auth/reset-password-page.tsx` | Susunan `/reset-password` memakai shell/brand/field yang sama |
| `web/src/lib/strings.ts` | String baru (`auth.titleFirst/accent/rest`) |
| `web/tests/visual/login.spec.ts` (baru) | QA visual: gelap, terang, responsif, reset |

---

### Task 1: Shell login baru — token, komponen, dan halaman `/masuk`

**Files:**
- Modify: `web/src/styles/index.css` (tambah blok token setelah `--login-hero-gradient`, dan utility baru)
- Create: `web/src/components/layout/auth-shell.tsx`
- Create: `web/src/components/layout/auth-brand.tsx`
- Create: `web/src/components/layout/auth-field.tsx`
- Modify: `web/src/features/auth/login-page.tsx`
- Modify: `web/src/lib/strings.ts` (tambah `auth.titleFirst`, `auth.titleAccent`, `auth.titleRest`)
- Modify: `docs/superpowers/specs/2026-11-11-login-page-redesign-design.md` §6.2 (koreksi: mode gelap TIDAK memakai kartu panel — form duduk di atas latar, sesuai referensi; panel putih hanya di mode terang)
- Test: `web/tests/visual/login.spec.ts` (baru)

**Interfaces:**
- Consumes: `STRINGS` (`web/src/lib/strings.ts`), komponen `Button` (`~/components/ui/button`), `Link` dari `react-router`, `lucide-react` (`Wallet`, `Mail`, `Lock`, `Eye`, `EyeOff`, `ArrowRight`, `Fingerprint`).
- Produces:
  - `AuthShell({ children }: { children: ReactNode })` — full-bleed latar + container max 1120 px; children diletakkan di grid 1 kolom (mobile) / 2 kolom (≥640 px).
  - `AuthBrand({ titleFirst, titleAccent, titleRest, subtitle, illustration }: { titleFirst: string; titleAccent: string; titleRest: string; subtitle: string; illustration?: boolean })` — ikon kartu + `<h1>` + subjudul + ilustrasi; `data-qa="login-brand"`, `data-qa="login-title"`, `data-qa="login-subtitle"`, `data-qa="login-illustration"`.
  - `AuthPanel({ children }: { children: ReactNode })` — kartu form max 420 px; `data-qa="login-panel"`.
  - `AuthField({ id, label, icon, error, trailing, ...inputProps })` — `icon: LucideIcon`; sisa props diteruskan ke `<input>` (reaktif dengan `register()` react-hook-form); `data-qa="login-field"`, `data-qa="login-input"`.

- [ ] **Step 1: Koreksi spec §6.2 (kartu panel)**

  Di `docs/superpowers/specs/2026-11-11-login-page-redesign-design.md`, ubah baris tabel "Input" agar menandai mode gelap tanpa kartu panel, dan tambahkan catatan: panel putih hanya untuk mode terang; mode gelap mengikuti referensi (form langsung di atas latar).

- [ ] **Step 2: Tulis tes visual yang gagal**

  Buat `web/tests/visual/login.spec.ts`:

  ```ts
  import { expect, test, type Page } from '@playwright/test'

  const OUT = 'tests/visual/out'

  async function setTheme(page: Page, mode: 'light' | 'dark') {
    await page.addInitScript((value) => {
      localStorage.setItem('pet.theme', value)
    }, mode)
    await page.emulateMedia({ colorScheme: mode })
  }

  test('login mode gelap — sesuai referensi', async ({ page }) => {
    await setTheme(page, 'dark')
    await page.goto('/masuk')
    await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()
    await expect(page.locator('[data-qa="login-brand"]')).toBeVisible()
    await expect(page.locator('[data-qa="login-title"]')).toBeVisible()
    await expect(page.locator('[data-qa="login-illustration"]')).toBeVisible()
    await expect(page.locator('[data-qa="login-field"]')).toHaveCount(2)
    await page.screenshot({ path: `${OUT}/login-dark.png` })
    await page.screenshot({ path: `${OUT}/login-dark-full.png`, fullPage: true })
  })

  test('login mode terang', async ({ page }) => {
    await setTheme(page, 'light')
    await page.goto('/masuk')
    await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()
    await expect(page.locator('[data-qa="login-input"]').first()).toBeVisible()
    await page.screenshot({ path: `${OUT}/login-light.png` })
  })

  test('login responsif tanpa overflow 320–1440', async ({ page }) => {
    await setTheme(page, 'dark')
    for (const width of [320, 390, 640, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/masuk')
      await page.waitForTimeout(200)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `@${width}px`).toBeLessThanOrEqual(0)
    }
  })
  ```

- [ ] **Step 3: Jalankan tes — harus gagal**

  Terminal A (server dev, biarkan jalan): `npm --prefix web run dev`
  Terminal B: `web\node_modules\.bin\playwright.cmd test --config playwright.visual.config.ts tests/visual/login.spec.ts` (dari folder `web`)

  Expected: FAIL — `data-qa="login-brand"` tidak ditemukan (halaman masih versi lama).

  Catatan: `playwright.visual.config.ts` menjalankan `webServer: pnpm dev`; karena `pnpm` hang, server harus sudah hidup di `http://localhost:5173` (config memakai `reuseExistingServer: true`). Jika browser Chromium belum terpasang, jalankan sekali `web\node_modules\.bin\playwright.cmd install chromium`.

- [ ] **Step 4: Tambah token CSS**

  Di `web/src/styles/index.css`, tambahkan blok token `--login-*` (nilai persis dari tabel Global Constraints) ke dalam `:root` (setelah blok `--login-hero-gradient`) dan ke dalam `.dark` (setelah `--sky-gradient`). Tambahkan utility:

  ```css
  @utility login-field {
    background: var(--login-input-bg);
    border-color: var(--login-input-border);
    color: var(--login-title);

    &::placeholder {
      color: var(--login-placeholder);
    }
  }
  ```

- [ ] **Step 5: Tambah string**

  Di `web/src/lib/strings.ts`, di dalam `auth`, tambahkan:

  ```ts
  titleFirst: 'Personal',
  titleAccent: 'Expense',
  titleRest: 'Tracker',
  ```

  `STRINGS.app.name` tetap dipakai sebagai sumber accessible name: `<h1>` dirender dari `titleFirst`, `titleAccent`, `titleRest` dengan spasi eksplisit sehingga teksnya persis "Personal Expense Tracker".

- [ ] **Step 6: Buat `auth-shell.tsx`**

  `web/src/components/layout/auth-shell.tsx`:

  - `AuthBackdrop`: `<div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">` berisi dua `<svg>`:
    - Wave atas: `viewBox="0 0 390 520"` `preserveAspectRatio="none"` `className="absolute inset-x-0 top-0 h-[62%]"`, dua `<path>`: satu `fill="var(--login-wave-top)"` (wilayah atas), satu `fill="var(--login-wave-top-deep)"` (wedge kanan-atas).
    - Wave bawah: `viewBox="0 0 390 320"` `className="absolute inset-x-0 bottom-0 h-[38%] w-full"`, dua `<path>`: `fill="var(--login-wave-bottom-a)"` dan `fill="var(--login-wave-bottom-b)"` yang saling menyilang.
    - Path precisely: wave atas = `M0 0 H390 V60 C300 96 250 170 150 232 C96 266 44 292 0 318 Z` (cyan) dan `M390 0 V176 C320 200 262 246 196 286 C158 310 130 326 112 344 Z` (deep); wave bawah = `M0 250 C90 208 168 262 252 226 C318 198 364 214 390 206 V320 H0 Z` (a) dan `M0 214 C104 262 206 214 300 252 C348 272 374 276 390 270 V320 H0 Z` (b).
  - `AuthShell`: `<div className="relative isolate min-h-dvh overflow-hidden bg-[var(--login-bg)]">` → `<AuthBackdrop />` → `<div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col justify-center gap-10 px-5 pb-12 pt-[calc(env(safe-area-inset-top)+28px)] sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16">` → `{children}`.

- [ ] **Step 7: Buat `auth-brand.tsx`**

  `web/src/components/layout/auth-brand.tsx`:

  - `AuthChartArt`: `<svg aria-hidden viewBox="0 0 220 200" className="...">` berisi: kartu bar chart miring (`transform="rotate(-12 110 100)"`) dengan 3 bar gradien cyan, garis grid tipis, dan koin bundar "Rp" (lingkaran gradien + teks putih `Rp` bold). Semua warna dari `var(--login-*)`.
  - `AuthBrand`:
    ```tsx
    <div data-qa="login-brand" className="flex flex-col items-start gap-5">
      <span className="grid size-16 place-items-center rounded-[18px] bg-[var(--login-icon-card)] shadow-[0_12px_32px_var(--login-icon-glow)]">
        <Wallet aria-hidden strokeWidth={1.75} className="size-8 text-primary-500" />
      </span>
      <h1 data-qa="login-title" className="text-[clamp(30px,8.6vw,46px)] font-bold leading-[1.06] tracking-[-0.02em] text-[var(--login-title)]">
        <span className="block">{titleFirst}</span>
        <span className="block">
          <span className="text-[var(--login-title-accent)]">{titleAccent}</span> {titleRest}
        </span>
      </h1>
      <p data-qa="login-subtitle" className="max-w-[19rem] text-[15px] leading-snug text-[var(--login-subtitle)]">{subtitle}</p>
      {illustration ? <AuthChartArt /> : null}
    </div>
    ```
    `AuthChartArt` diberi `data-qa="login-illustration"` pada elemennya (elemen terluar), dan disembunyikan di bawah 360 px lewat `className="hidden min-[360px]:block w-[min(72vw,240px)]"`.

- [ ] **Step 8: Buat `auth-field.tsx`**

  `web/src/components/layout/auth-field.tsx`:

  ```tsx
  import type { ComponentProps, ReactNode } from 'react'
  import type { LucideIcon } from 'lucide-react'

  type AuthFieldProps = ComponentProps<'input'> & {
    id: string
    label: string
    icon: LucideIcon
    error?: string
    trailing?: ReactNode
  }

  export function AuthField({ id, label, icon: Icon, error, trailing, ...inputProps }: AuthFieldProps) {
    return (
      <div data-qa="login-field" className="flex flex-col gap-2">
        <label htmlFor={id} className="flex items-center gap-2 text-[15px] font-medium text-[var(--login-label)]">
          <Icon aria-hidden strokeWidth={1.75} className="size-[18px]" />
          {label}
        </label>
        <div className="relative">
          <input
            id={id}
            data-qa="login-input"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="h-14 w-full rounded-full border px-5 text-base outline-none transition-colors login-field focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-red-500"
            {...inputProps}
          />
          {trailing ? <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</span> : null}
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{error}</p>
        ) : null}
      </div>
    )
  }
  ```

  `AuthPanel` (file yang sama): `<div data-qa="login-panel" className="w-full max-w-[420px] justify-self-center rounded-[28px] border border-[var(--login-panel-border)] bg-[var(--login-panel-bg)] p-6 shadow-card sm:p-8">`. Di mode gelap `--login-panel-bg` disetel transparan lewat token (`#111d33` → dipakai hanya bila panel dipakai; kalau panel gelap tidak dipakai, setel `--login-panel-bg: transparent`).

- [ ] **Step 9: Rakit ulang `login-page.tsx`**

  Ganti isi `return` pada `web/src/features/auth/login-page.tsx` dengan:

  ```tsx
  return (
    <AuthShell>
      <AuthBrand
        titleFirst={STRINGS.auth.titleFirst}
        titleAccent={STRINGS.auth.titleAccent}
        titleRest={STRINGS.auth.titleRest}
        subtitle={STRINGS.app.tagline}
      />
      <AuthPanel>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          <AuthField id="email" label={STRINGS.auth.email} icon={Mail} type="email"
            autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false}
            placeholder={STRINGS.auth.emailPlaceholder} {...register('email')} />
          <AuthField id="password" label={STRINGS.auth.password} icon={Lock}
            type={showPassword ? 'text' : 'password'} autoComplete="current-password"
            placeholder={STRINGS.auth.passwordPlaceholder} {...register('password')}
            trailing={<button type="button" onClick={() => setShowPassword((c) => !c)}
              aria-label={showPassword ? STRINGS.auth.hidePassword : STRINGS.auth.showPassword}
              className="grid size-10 place-items-center rounded-full text-text-faint outline-none transition-colors hover:text-text-muted focus-visible:ring-2 focus-visible:ring-ring">
              {showPassword ? <Eye aria-hidden strokeWidth={1.75} className="size-5" /> : <EyeOff aria-hidden strokeWidth={1.75} className="size-5" />}
            </button>} />
          {formError ? <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{formError}</p> : null}
          <Button type="submit" size="full" disabled={isSubmitting}
            className="h-14 bg-gradient-to-r from-[#16c4f8] to-[#0ea5e9] font-semibold text-white shadow-[0_10px_28px_rgb(13_177_232/0.45)]">
            {isSubmitting ? STRINGS.auth.submitting : STRINGS.auth.submit}
            <ArrowRight aria-hidden strokeWidth={2} className="size-5" />
          </Button>
          {passkeyAvailable ? (/* blok passkey, gaya baru: pemisah garis + tombol outline */) : null}
          <div className="flex items-center gap-3">
            <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
            <Link to="/reset-password" className="rounded-full px-2 py-1 text-sm font-semibold text-[var(--login-link)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring outline-none">
              {STRINGS.auth.forgotPassword}
            </Link>
            <span aria-hidden className="h-px flex-1 bg-[var(--login-divider)]" />
          </div>
        </form>
      </AuthPanel>
    </AuthShell>
  )
  ```

  Catatan wajib:
  - `<h1>` dari `AuthBrand` tetap punya accessible name "Personal Expense Tracker" (tiga span dalam satu h1, dipisah spasi).
  - **Aksesibilitas tombol passkey (wajib):** e2e memakai `getByRole('button', { name: 'Masuk' })` dengan pencocokan **substring**. Tombol passkey yang bernama "Masuk dengan passkey" akan ikut cocok → strict-mode error. Ubah `STRINGS.auth.passkey.login` dari "Masuk dengan passkey" menjadi **"Gunakan passkey"** (konsisten dengan spec §6.4: blok passkey tetap, menyesuaikan palet baru). `web/e2e/auth.spec.ts` tidak menyebut passkey → tidak perlu diubah. Verifikasi juga `STRINGS.auth.passkey.pending` ("Menunggu passkey…") tetap aman (tidak memuat "Masuk").
  - `useThemeColor('#0DB1E8')` tetap dipanggil (tema browser bar).
  - Hapus blok hero lama (`login-hero-gradient`, SVG gelombang bawah hero) dan impor yang tak terpakai (`Wallet` masih dipakai di `AuthBrand`, `Label`/`Input` tak dipakai lagi di halaman ini).

- [ ] **Step 10: Jalankan tes visual — harus hijau**

  Dari folder `web`: `node_modules\.bin\playwright.cmd test --config playwright.visual.config.ts tests/visual/login.spec.ts`

  Expected: 3 passed.

- [ ] **Step 11: Baca screenshot dan perbaiki yang tidak cocok**

  Buka `web/tests/visual/out/login-dark.png` dan `login-light.png`. Periksa: waves tidak menutupi teks; ikon kartu terlihat; judul dua baris; ikon label di kiri label; input pill tanpa ikon; tombol gradien + glow; "Lupa password?" diapit garis; di 390 px tidak ada elemen yang terpotong. Iterasi class/CSS sampai cocok dengan referensi.

- [ ] **Step 12: Validasi typecheck, lint, unit, bundle**

  Dari root: `npm --prefix web run typecheck` → `npm --prefix web run lint` → `npm --prefix web run test` → `npm --prefix web run build:check`

  Expected: semua lulus; bundle initial JS tetap di bawah 150 kB gzip (baseline terakhir ~135,6 kB).

- [ ] **Step 13: Commit**

  ```bash
  git add web/src/styles/index.css web/src/components/layout/auth-shell.tsx web/src/components/layout/auth-brand.tsx web/src/components/layout/auth-field.tsx web/src/features/auth/login-page.tsx web/src/lib/strings.ts web/tests/visual/login.spec.ts docs/superpowers/specs/2026-11-11-login-page-redesign-design.md
  git commit -m "feat(web): revisi halaman login sesuai referensi (gelap+terang+responsif)"
  ```

---

### Task 2: Halaman `/reset-password` memakai shell yang sama

**Files:**
- Modify: `web/src/features/auth/reset-password-page.tsx`
- Test: `web/tests/visual/login.spec.ts` (tambah satu test)

**Interfaces:**
- Consumes: `AuthShell`, `AuthBrand`, `AuthPanel`, `AuthField` dari Task 1; `STRINGS.auth.resetTitle`, `STRINGS.auth.resetSubtitle`.
- Produces: tidak ada API baru.

- [ ] **Step 1: Tulis tes yang gagal**

  Tambah ke `web/tests/visual/login.spec.ts`:

  ```ts
  test('reset password memakai shell yang sama', async ({ page }) => {
    await setTheme(page, 'dark')
    await page.goto('/reset-password')
    await expect(page.getByRole('heading', { name: 'Atur ulang password' })).toBeVisible()
    await expect(page.locator('[data-qa="login-brand"]')).toBeVisible()
    await expect(page.locator('[data-qa="login-panel"]')).toBeVisible()
    await page.screenshot({ path: `${OUT}/reset-dark.png` })
  })
  ```

- [ ] **Step 2: Jalankan tes — harus gagal**

  `node_modules\.bin\playwright.cmd test --config playwright.visual.config.ts tests/visual/login.spec.ts` (dari `web`)

  Expected: FAIL — `data-qa="login-brand"` tidak ada di halaman reset.

- [ ] **Step 3: Rakit ulang `reset-password-page.tsx`**

  Ganti dua blok hero lama (`login-hero-gradient` + SVG) dengan:

  ```tsx
  <AuthShell>
    <AuthBrand titleFirst={STRINGS.auth.resetTitle} titleAccent="" titleRest="" subtitle={STRINGS.auth.resetSubtitle} />
    <AuthPanel>{/* form langkah email / langkah reset, field memakai AuthField */}</AuthPanel>
  </AuthShell>
  ```

  Karena `AuthBrand` selalu merender judul dua baris, untuk halaman reset gunakan prop `titleFirst={STRINGS.auth.resetTitle}`, `titleAccent=""`, `titleRest=""` — dan `AuthBrand` MELEWATI baris kedua bila `titleAccent` dan `titleRest` kosong (kondisi di dalam komponen: render baris kedua hanya bila salah satu berisi teks). Aksesibilitas: `<h1>` halaman reset tetap "Atur ulang password".
  Field (email, kode, password baru, konfirmasi) memakai `AuthField` dengan ikon `Mail`, `KeyRound`, `Lock`, `Lock`, dan tombol mata pada field password baru.
  Judul `<h1>` pada halaman reset memakai `STRINGS.auth.resetTitle` (bukan `STRINGS.app.name`) — sesuaikan implementasinya.

- [ ] **Step 4: Jalankan tes — harus hijau**

  `node_modules\.bin\playwright.cmd test --config playwright.visual.config.ts tests/visual/login.spec.ts`

  Expected: 4 passed.

- [ ] **Step 5: Validasi typecheck, lint, unit**

  `npm --prefix web run typecheck` → `npm --prefix web run lint` → `npm --prefix web run test`

- [ ] **Step 6: Commit**

  ```bash
  git add web/src/features/auth/reset-password-page.tsx web/tests/visual/login.spec.ts web/src/lib/strings.ts
  git commit -m "feat(web): halaman reset password memakai shell auth baru"
  ```

---

### Task 3: Validasi menyeluruh, e2e live, dan pembaruan memory

**Files:**
- Modify: `.agent/task-history.md` (tambah entri)
- Modify: `.agent/README.md` (antrean: tandai item login-revisi selesai)
- Modify: `docs/ui-ux-finance-mobile-first.md` bila token login perlu didokumentasikan (bagian §3 token)

**Interfaces:**
- Consumes: stack Docker Compose yang sudah hidup (`db`, `api`, `caddy` di `http://localhost`).
- Produces: catatan memory repo yang sesuai kode final.

- [ ] **Step 1: Build SPA dan muat ke stack lokal**

  Dari root: `npm --prefix web run build` → `docker compose -f infra/docker-compose.yml restart caddy`

  Verifikasi: `curl -s -o NUL -w "%{http_code}" http://localhost/` → 200.

- [ ] **Step 2: Jalankan e2e auth (live)**

  Pastikan container `api` memakai image terbaru: `docker compose -f infra/docker-compose.yml build api` lalu `docker compose -f infra/docker-compose.yml up -d api`.
  Password akun uji: `docker compose -f infra/docker-compose.yml run --rm api --spring.profiles.active=cli reset-password pemilik@example.com` (tetap pakai password uji yang tidak_shared di repo; jalankan dengan variabel shell, jangan tulis ke file).
  Dari folder `web`: `$env:PET_BASE_URL='http://localhost'; $env:PET_EMAIL='pemilik@example.com'; $env:PET_PASSWORD='<password>'; node_modules\.bin\playwright.cmd test`

  Expected: 4 passed (login, pengaturan, logout/relogin, password salah).

- [ ] **Step 3: Jalankan seluruh QA visual**

  Dari folder `web`: `node_modules\.bin\playwright.cmd test --config playwright.visual.config.ts`

  Expected: semua suite visual lulus (termasuk `smoke-login` yang kini menampilkan desain baru).

- [ ] **Step 4: Cek bundle akhir**

  `npm --prefix web run build:check` → initial JS < 150 kB gzip.

- [ ] **Step 5: Update memory repo**

  - `.agent/task-history.md`: entri "Revisi halaman login sesuai referensi" — apa yang berubah, hasil validasi nyata (angka tes, ukuran bundle, screenshot).
  - `.agent/README.md`: tambahkan/pertahankan butir antrean sebagai selesai.
  - `.agent/testing.md`: catat bahwa `pnpm` tidak bisa dipakai di mesin ini (gunakan `npm --prefix web …`) dan cara menjalankan QA visual (`node_modules\.bin\playwright.cmd` + server dev manual).

- [ ] **Step 6: Commit**

  ```bash
  git add .agent/task-history.md .agent/README.md .agent/testing.md docs/ui-ux-finance-mobile-first.md
  git commit -m "docs(agent): catat revisi halaman login + hasil validasi"
  ```
