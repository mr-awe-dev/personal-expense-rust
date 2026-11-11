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

### 6.2 Visual per tema

| Elemen | Gelap | Terang |
|---|---|---|
| Latar | navy pekat `#0a1428` → `#0d1f3d` | langit pucat `#f4f9fe` → `#e6f3fc` |
| Ombak atas (2 bentuk) | cyan `#2ec5f0` (gumpalan kiri-atas) + biru pekat `#1668a8` → `#0f4f85` (lens kanan-atas) | `#b3e0fa` + `#8ecbf0` → `#6bb8e8` |
| Gelombang bawah | biru `#1b6fd4` / `#0d8ad6` | `#9fd8f7` / `#c9e9fb` |
| Judul | "Personal"/"Tracker" putih, "Expense" gradien cyan | "Personal"/"Tracker" `#0f172a`, "Expense" `#0db1e8` |
| Subjudul | `#9fb3c8` | `#5b6b80` |
| Label + ikon | putih | `#0f172a` |
| Input | `#16233f`, tanpa border | `#ffffff`, border `#e3ebf3` + shadow halus |
| Placeholder | `#7c8ba3` | `#64748b` (≥4,5:1 di atas putih) |
| Tombol | gradien `#16c4f8` → `#0ea5e9` + glow cyan | sama |
| "Lupa password?" | `#22c8f5` | `#0db1e8` |
| Garis pembatas | `#24406b` | `#d8e3ec` |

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
