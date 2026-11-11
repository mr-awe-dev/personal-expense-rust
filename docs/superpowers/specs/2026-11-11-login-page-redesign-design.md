# Design — Revisi halaman masuk (login) sesuai referensi `docs/revisi-tampilan-login.png`

Tanggal: 2026-11-11 · Status: disetujui owner (ringkasan chat + 2 pertanyaan)

## 1. Intent & why

Halaman masuk saat ini memakai hero biru gradasi diagonal + ikon dompet bulat + judul terpusat.
Referensi baru (mockup `docs/revisi-tampilan-login.png`, mode gelap, mobile) bergaya
"laut malam": latar navy pekat dengan gelombang besar, ikon aplikasi berbentuk kartu putih,
judul rata-kiri dua baris dengan kata "Expense" berwarna cyan, label form dengan ikon di
sebelahnya, input pill tanpa ikon di dalam, tombol gradien bersinar, dan "Lupa password?"
diapit garis tipis.

Owner meminta: ikuti referensi tersebut, **mode terang ikut disesuaikan**, dan **responsif**.
Tujuan: halaman masuk jadi lebih "premium" dan konsisten dengan wave/gradient yang sudah
dipakai halaman lain (Goals/Transaksi), serta terbaca baik di HP maupun desktop.

## 2. Goals

1. Mode gelap mobile sesuai referensi: latar + gelombang, kartu ikon, judul 2 baris, form pill.
2. Mode terang yang setara (bukan sekadar inversi): langit pucat, gelombang biru muda, teks navy,
   input putih berborder, tombol sama.
3. Responsif 320–1440 px tanpa overflow horizontal; desktop jadi dua kolom.
4. Nol aset gambar baru — semua dari token CSS + SVG inline.
5. Struktur tes yang ada tetap hijau (e2e, visual QA, unit).

## 3. Non-goals & anti-goals

- **Anti-goal:** menyalin render 3D di referensi. Aturan repo (`docs/ui-ux-finance-mobile-first.md`
  §Goals) melarang mereproduksi gambar referensi → ilustrasi digambar ulang sebagai SVG gaya app.
- **Anti-goal:** mengubah alur/endpoint auth. Tidak ada perubahan API, tidak ada tautan daftar
  (tetap tidak ada signup).
- **Non-goal:** redesign visual halaman `/reset-password`. Halaman itu tetap memakai shell yang
  sama agar konsisten, dengan isi (judul, subjudul, form) miliknya sendiri.
- **Non-goal:** render 3D/WebGL, animasi wave berat, atau aset font baru.

## 4. Constraints (dari repo & tes)

| Batasan | Sumber |
|---|---|
| `heading` bernama "Personal Expense Tracker" | `web/e2e/auth.spec.ts:13` |
| `getByLabel('Email'/'Password', { exact: true })` | `web/e2e/auth.spec.ts:15-16` |
| `getByRole('button', { name: 'Masuk' })` | `web/e2e/auth.spec.ts:17` |
| Screenshot `tests/visual/out/smoke-login.png` (390×844) | `web/tests/visual/smoke.spec.ts:126` |
| Nol overflow horizontal 320–1440 | `web/tests/visual/qa.spec.ts:242` |
| Token saja, tanpa hex literal di komponen | `AGENTS.md` §Conventions, `docs/ui-ux-finance-mobile-first.md` §3 |
| String UI di `web/src/lib/strings.ts` | `AGENTS.md` §Conventions |
| Copy UI bahasa Indonesia | `AGENTS.md` §Conventions |
| Lebar desktop max 1120 px terpusat | `web/tests/visual/smoke.spec.ts:135` |
| `pnpm` tidak bisa dipakai di mesin ini (corepack hang) → pakai `npm --prefix web …` | lingkungan |

## 5. Approaches

- **A — Token + SVG inline (DIPILIH).** Token baru `--login-*` di `web/src/styles/index.css`
  (variant `:root` dan `.dark`), latar full-bleed dari beberapa jalur SVG + gradien CSS,
  ilustrasi digambar tangan sebagai SVG. Nol aset biner, pertukaran tema cukup ganti token,
  responsif mulus.
- **B — Aset gambar (ditolak).** PNG/WebP 2 varian (gelap/terang). Paling mirip persis, tapi 2 aset
  biner, tidak adaptsif terhadap lebar, teks tetap butuh token, dan menyalin render referensi
  bertentangan dengan aturan repo.

## 6. Keputusan desain

### 6.1 Struktur

Komponen baru `web/src/components/layout/auth-hero.tsx`:

- `AuthBackground` — latar full-bleed: gradien dasar + gelombang SVG (gelombang besar
  kanan-atas, dua gelombang menyilang di bawah).
- `AuthHero` — ikon kartu putih + judul 2 baris + subjudul + slot ilustrasi.
- `AuthIllustration` — SVG buatan sendiri: kartu bar chart miring + koin "Rp" + kilau.

Halaman `login-page.tsx` memakai `AuthHero` yang sama dengan `reset-password-page.tsx` agar
konsisten; judul/subjudul tiap halaman tetap dari `STRINGS`.

### 6.2 Visual per tema (revisi "premium fintech", 2026-11-11)

Referensi: `docs/design/login-reference.png`. Palet mengikuti brief premium-fintech; token tetap
dipisah per tema (bukan inversi).

| Token | Gelap | Terang |
|---|---|---|
| `--login-bg` | `#070D1C → #0B1428 → #101B32` | `#F5F8FC → #EEF4FB → #E6EEFA` |
| `--login-surface` / `--login-foreground` | `#101B32` / `#FFFFFF` | `#FFFFFF` / `#101828` |
| `--login-muted` | `#8A9BB8` | `#64748B` |
| `--login-border` | `#1E2A45` | `#E2E8F0` |
| `--login-accent` (cyan) | `#16C7F3` | `#06B6D4` |
| `--login-accent-blue` | `#1677FF` | `#1677FF` |
| `--login-input-bg` / `--login-input-border` | `#101B32` / `#22304F` | `#FFFFFF` / `#E2E8F0` |
| `--login-placeholder` | `#94A3B8` (6,7:1) | `#64748B` (4,8:1) |
| `--login-focus` | `#1677FF` | `#1677FF` |
| `--login-cta-from` → `--login-cta-to` | `#16C7F3 → #1677FF` | sama |
| `--login-panel-bg` / `--login-panel-border` | `rgb(255 255 255 / .03)` / `rgb(255 255 255 / .06)` | `rgb(255 255 255 / .82)` / `#E2E8F0` |
| Ombak atas | `#16C7F3` + `#1677FF` | `#CFE9FA` + `#A9D7F4` |
| Gelombang bawah | `#1677FF` + `#16C7F3` | `#B7E0F8` + `#D6ECFB` |

Judul "Expense" memakai `--login-accent`; ikon label memakai foreground; tautan
"Lupa password?" memakai `--login-link` (= accent per tema).

Semua warna masuk sebagai token `--login-*`; komponen tidak boleh hex literal.

**Koreksi (2026-11-11, saat implementasi):** mode gelap **tidak memakai kartu panel** di belakang
form — form duduk langsung di atas latar gelap, persis seperti referensi. Kartu panel putih hanya
dipakai di mode terang (di langit pucat, panel putih memisahkan form dari latar). Konsekuensi:
token `--login-panel-bg` = `transparent` dan `--login-panel-border` = `transparent` pada `.dark`.

### 6.3 Layout

- **< 640 px (mobile):** satu kolom. Urutan: ikon kartu → judul 2 baris → subjudul →
  ilustrasi (disembunyikan di < 360 px) → form → tombol → blok passkey → "Lupa password?".
- **≥ 1024 px (desktop):** dua kolom dalam wadah max 1120 px. Kiri: ikon + judul +
  subjudul + ilustrasi. Kanan: kartu form max 420 px (gelap: panel `#111d33` + border
  `#1f3352`; terang: putih + shadow card).
- Background tetap full-bleed sampai tepi layar (bukan max-width).

### 6.4 Komponen form

- Ikon email/kunci dipindah **dari dalam input ke samping label** (sesuai referensi).
- Input: `h-14`, `rounded-full`, tanpa ikon di dalam; ikon mata tetap di kanan input password.
- Tombol submit: `h-14`, gradien cyan + `shadow` glow, teks "Masuk" + ikon panah kanan (aria-hidden).
- Blok passkey tetap (fitur aktif): pemisah "atau" + tombol outline yang mengikuti palet baru.
- "Lupa password?" diapit dua garis tipis (referensi).
- **Slot pesan error tiap field selalu selebar 1rem** dan pesan error level form diletakkan
  **di bawah** tombol submit — supaya tombol submit tidak bergeser saat pesan muncul
  (fokus tombol tidak boleh melorot dari bawah jari pengguna).
- **Jarak antar field rapat** (sesuai mockup): jarak input email → label "Password" = 28px
  (mockup 32px). `AuthField` memakai `gap-2` hanya antara label dan input (slot error menempel
  ke input), dan form memakai `gap-3`.
- **Ikon aplikasi 88px** (radius 24px, ikon dompet 44px) — kartu putih berdiri di atas gumpalan
  cyan seperti di mockup. Judul `clamp(30px, 8.4vw, 44px)`. Ilustrasi 142px dan menempel tepi
  kanan layar (`right: -20px`) seperti di mockup.
- **Halaman muat satu layar** di 390×844 (mockup juga muat satu layar; halaman kita punya
  tombol passkey tambahan yang tidak ada di mockup).

### 6.6 Brand, ilustrasi, dan panel (revisi premium fintech)

- **Ikon aplikasi**: dompet (lucide `Wallet`) di dalam kartu 88px radius 24px + glow cyan.
- **Judul**: "Personal" / "Expense Tracker" (kata "Expense" cyan), `clamp(30px, 8.4vw, 44px)`.
- **Ilustrasi**: SVG buatan sendiri — struk kertas miring + dompet miring + koin "Rp" + kilau,
  142px di mobile (menempel tepi kanan layar) dan 220px di desktop. Warna dari token
  (`--login-accent`, `--login-accent-blue`, `--login-illustration-paper`) supaya ikut tema.
- **Panel form**: "kaca halus" — `rgb(255 255 255 / .03)` + border `rgb(255 255 255 / .06)` +
  `backdrop-blur-xl` di mode gelap (nyaris tak terlihat, sesuai referensi: form melayang di
  atas latar); kartu putih 82% + border `#E2E8F0` di mode terang.

### 6.7 Pengalih tema di halaman auth

Pilihan Terang/Gelap/Sistem dalam pil kecil di pojok kanan atas (`auth-theme-toggle.tsx`),
memakai `lib/theme.ts` yang sudah ada: preferensi tersimpan di `localStorage` (`pet.theme`),
mode sistem dihormati, dan `public/theme-init.js` menerapkan tema sebelum paint pertama
(anti-FOUC). Transisi ganti tema memakai riak View Transitions yang sudah ada.

### 6.8 Animasi (semuanya tunduk `prefers-reduced-motion`)

| Animasi | Detail |
|---|---|
| Masuk halaman | Identitas naik halus (`login-rise`, 240ms, delay 0); panel form **fade saja** (`login-fade`) — tidak boleh menggeser tombol submit dari bawah jari pengguna |
| Latar | Ombak bergeser sangat lambat (`login-drift`, 28s, alternate) — dimatikan saat reduced motion |
| Fokus input | Border → `--login-focus` + ring 2px, transisi 200ms |
| Tombol | Hover/press bawaan komponen `Button` + gradien cyan→blue |
| Matikan/nyalakan password | Ikon mata berganti dengan animasi kecil (`auth-eye-swap`) |

### 6.5 String

`STRINGS.auth` tambah: `titleFirst` ("Personal"), `titleAccent` ("Expense"), `titleRest`
("Tracker"). Heading login dirender dari tiga potongan dalam satu `<h1>` sehingga accessible
name tetap "Personal Expense Tracker" (syarat e2e).

## 7. Yang tersisa untuk builder

1. Token `--login-*` di `web/src/styles/index.css` (`:root` + `.dark`) + utility bila perlu.
2. `web/src/components/layout/auth-hero.tsx` (background, hero, ilustrasi SVG).
3. `login-page.tsx` memakai shell baru; `reset-password-page.tsx` ikut memakai hero yang sama.
4. `STRINGS` tambahan.
5. Validasi: `typecheck` → `lint` → `test` → `build:check` → visual QA (390×844 gelap & terang)
   → e2e auth (live stack).
6. Update `.agent/` memory (task-history, README queue) sesuai aturan repo.
