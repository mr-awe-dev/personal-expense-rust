---
name: ui-ux-finance-mobile-first
description: (NON-NORMATIVE / REFERENSI LAMA) Spesifikasi UI/UX mobile-first untuk aplikasi keuangan yang berbeda. Dokumen ini disimpan sebagai referensi inspirasi saja, BUKAN sumber kebenaran untuk proyek personal-expense. Gambar referensi di docs/reference/*.png tidak tersedia dan palet/warna di sini bertentangan dengan desain sistem yang sudah diimplementasikan (teal, lihat web/src/styles/index.css). Gunakan functional spec v5 dan tokens yang sudah ada sebagai sumber kebenaran.
---

# SKILL: UI/UX Finance App — Mobile First (v2) [NON-NORMATIF]

> **Peringatan penting untuk proyek `personal-expense`:**
>
> 1. Dokumen ini menggambarkan aplikasi keuangan yang **berbeda** (Dashboard / AI Insights / Goals dengan palet biru `#0DB1E8`).
> 2. Aplikasi ini saat ini mengimplementasikan desain sistem **teal** (`--primary: oklch(0.51 0.1 185)`) dengan komponen Radix/shadcn. Lihat `web/src/styles/index.css` dan komponen yang sudah ada.
> 3. Gambar referensi yang diminta di `docs/reference/*.png` **tidak ada di repositori** ini, sehingga banyak nilai visual di bawah tidak dapat diverifikasi.
> 4. Sumber kebenaran untuk UI/UX proyek ini adalah **functional spec v5** di `docs/` dan **kode yang sudah diimplementasikan** di `web/src/`.
> 5. Dokumen ini boleh dibaca sebagai inspirasi, tetapi jangan diterapkan secara langsung tanpa memeriksa spesifikasi dan tokens proyek yang sebenarnya.
>
> Terakhir diperbarui: 2026-10-23.

Sumber kebenaran visual: gambar referensi berisi 3 layar ponsel (kiri→kanan): **Dashboard (Home)**, **AI Insights**, **Goals**.
Semua ukuran/warna di dokumen ini adalah **estimasi dari gambar** (basis lebar 390px). Bila ada file desain asli (Figma), nilai di sana menang. Bila dokumen ini bertentangan dengan gambar referensi pada hal visual, **gambar menang**, lalu perbarui dokumen ini.

---

## 0. Aturan Emas

1. **Gambar referensi wajib dibuka dan dibandingkan** (lihat §1). Dilarang membangun hanya dari teks dokumen.
2. **Mobile-first**: tulis gaya dasar untuk 360–430px; `sm:/md:/lg:/xl:` hanya menambah layout, bukan memperbaiki.
3. **Hanya UI aplikasi yang direplikasi.** JANGAN dibuat: bingkai ponsel, status bar "9:41", ikon sinyal/wifi/baterai, home indicator (garis hitam bawah), latar abu presentasi (#D5D9DD), bayangan bingkai. Itu chrome mockup. Gunakan `env(safe-area-inset-*)` untuk area sistem sebenarnya (§3.3).
4. **Perangkat besar = layout berbeda, bukan efek lebih berat.** Komponen, warna, dan animasi sama; hanya grid/ukuran yang berubah. Tidak ada JS tambahan khusus desktop.
5. **Performa di atas dekorasi.** Gradient/tekstur memakai CSS atau SVG ringan, bukan gambar besar.
6. Jangan menambah fitur/elemen visual yang tidak ada di gambar, kecuali ditandai **[EKSTENSI]**.
7. **Jangan menyalin angka/teks gambar yang salah** (§9): "Emergency Found" → "Emergency Fund"; persen goal dihitung dari data.

---

## 1. Gambar Referensi & Verifikasi Visual

### 1.1 Penyimpanan referensi (dikerjakan pemilik proyek sekali di awal)
Simpan gambar asli di `docs/reference/reference-full.png` (1269×952), lalu potong per layar (koordinat estimasi; sesuaikan bila perlu):

```bash
cd docs/reference
magick reference-full.png -crop 350x760+70+73   home.png
magick reference-full.png -crop 352x762+458+118 insights.png
magick reference-full.png -crop 350x760+848+73  goals.png
```

Agen WAJIB:
1. Membuka `home.png`, `insights.png`, `goals.png` sebelum menulis kode tiap layar.
2. Membandingkan hasil render dengan crop yang sesuai setelah selesai tiap layar (§12).
3. Bila file referensi tidak ada, berhenti dan minta pengguna menyediakannya. Jangan menebak.

### 1.2 Area yang diabaikan saat membandingkan
Bingkai ponsel, status bar, home indicator, foto avatar, ilustrasi 3D karakter. Perbandingan fokus pada: tata letak, warna, radius, tipografi, ikon, tick bar, chart.

---

## 2. Stack & Struktur

- Vite + React + TypeScript + Tailwind. Ikon: `lucide-react` (impor per-ikon). Tanpa UI kit berat.
- Chart: **SVG + CSS buatan sendiri** (§8.1). Jangan pakai Chart.js/Recharts/ECharts.
- Routing code-split (`React.lazy`): `/` Dashboard, `/insights`, `/goals`.

```
src/
  styles/tokens.css          # CSS variables (§3) + @theme Tailwind
  components/ui/             # Button, IconButton, Card, Pill, Badge, TickProgress, IconCircle, ListRow
  components/charts/         # SpendingAreaChart.tsx
  features/dashboard/        # BalanceCard, IncomeExpenseCards, SpendingOverview
  features/insights/         # InsightCard, SuggestionList
  features/goals/            # GoalsHero, GoalCard, GoalList
  lib/format.ts              # Intl.NumberFormat helpers
  lib/series.ts              # generator data chart deterministik + downsample
  mocks/                     # data mock (§9.3)
  i18n/                      # en.json (default), id.json
docs/reference/              # gambar referensi (§1)
tests/visual/                # Playwright (§13)
```

---

## 3. Design Tokens

Tulis sebagai CSS variables; petakan ke Tailwind. Komponen hanya boleh memakai token, tanpa hex di komponen.

```css
:root {
  /* Brand */
  --primary-500: #0DB1E8;   /* tombol utama, ikon lingkaran insight */
  --primary-400: #3CC4F0;
  --primary-300: #8ED8F3;
  --primary-100: #DFF3FB;   /* tint ikon biru */

  /* Neutral */
  --bg-app:      #F5F7FA;   /* latar AI Insights & ujung bawah gradient */
  --bg-surface:  #FFFFFF;   /* kartu putih, baris list, kartu Income/Expense */
  --bg-muted:    #F1F3F7;   /* goal item di dalam kartu Goals */
  --text-strong: #0F172A;
  --text-muted:  #8A94A6;
  --text-faint:  #A7AFBD;
  --icon-neutral-bg: #E8ECF1; --icon-neutral: #5B6475;

  /* Semantik / kategori */
  --pink-500:#E24A8D;   --pink-100:#FCE8F0;
  --pink-text:#E8709F;                         /* teks pill bulan */
  --red-500:#E5484D;    --red-100:#FDECEC;
  --purple-500:#8B5CF6; --purple-100:#EFE9FB;
  --orange-500:#F28C3A; --orange-100:#FDEEE2;
  --mint-500:#19C3A6;   --mint-100:#DDF6F0;

  /* Hero gradient (Dashboard & Goals) */
  --hero-gradient: linear-gradient(180deg,#0BB0E7 0%,#25BDEC 30%,#7CD2F1 62%,#CFEBF7 85%,var(--bg-app) 100%);

  /* Radius */
  --r-xl: 28px;  /* balance, insight, container Goals */
  --r-lg: 22px;  /* Income/Expense, goal item */
  --r-md: 20px;  /* baris spending/suggestion */
  --r-full: 9999px;

  /* Shadow (sangat lembut) */
  --shadow-card: 0 8px 24px rgba(15,23,42,.06);
  --shadow-soft: 0 2px 8px rgba(15,23,42,.04);

  /* Spacing */
  --page-x: 16px;
  --gap: 12px;

  /* Tick progress (§8.2) */
  --tick-w: 1.5px;
  --tick-pitch: 3px;
}
```

> **Verifikasi warna wajib**: ambil sampel dengan color picker dari `docs/reference/*.png` untuk `--bg-surface` vs `--bg-muted` pada kartu Income/Expense, baris spending, dan goal item. Estimasi saat ini: Income/Expense dan baris list = putih dengan `--shadow-soft`; goal item = `--bg-muted`. Perbarui token bila hasil sampel berbeda.

### 3.1 Tipografi

Satu font sans geometris, **self-host satu variable font**, subset Latin, `font-display: swap`, preload. Angka uang: `font-variant-numeric: tabular-nums`.

**Pemilihan font (wajib dikerjakan di awal, lalu dikunci):**
1. Buat halaman uji `/dev/type` yang merender "Good morning", "$2,480", "$3,200", "Build your dream life", "You spent 18% more on food this month." pada 390px dengan kandidat: **Plus Jakarta Sans**, **Urbanist**, **Outfit**, **Manrope**, **Figtree**.
2. Bandingkan dengan gambar referensi (bentuk "g", "y", angka "2", "$", lebar huruf).
3. Pilih satu, tulis hasilnya di baris berikut, lalu hapus halaman uji.
   `FONT_TERPILIH: <isi>` (default bila ragu: Plus Jakarta Sans)

| Token | Mobile (px/line) | Weight | Dipakai untuk |
|---|---|---|---|
| display | 30/36 | 600 | "Good morning", "Build your dream life" |
| title | 26/32 | 600 | "AI Insights", "Goals" |
| headline | 24/32 | 600 | "You spent 18% more on food this month." |
| value-xl | 34/40 | 700 | Total Balance, **juga Income & Expense** |
| section | 20/28 | 500 | "Spending Overview", "AI Suggestions" |
| name | 20/28 | 600 | "Andrea Scarano" |
| body | 16/24 | 400–500 | judul baris, teks insight |
| label | 14/20 | 400 | "Total Balance", "Income", persen |
| caption | 12/16 | 400 | "Save $12/month", "$1,200/ $5000" |

Skala besar: `title/display/value-xl` naik via `clamp()`, maksimum +20% di `lg`. Body tidak diperbesar.

### 3.2 Dimensi referensi (basis 390px, toleransi ±10% sebelum dibandingkan dengan gambar)

| Elemen | Tinggi/ukuran |
|---|---|
| Kartu Total Balance (termasuk chart) | ±235px |
| Kartu Income / Expense | ±130px |
| Baris Spending Overview | ±68px |
| Kartu Smart Money Insight | ±310px |
| Baris AI Suggestion | ±80px |
| Goal item | ±135px |
| Hero Goals | ±220px |
| Tombol "Add Goal" | 56px |
| Tombol "View details" | 48px |
| IconButton header | 48×48px |

### 3.3 Safe area & warna status bar
- `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- `<meta name="theme-color">` diset per rute lewat satu efek ringan: `#0BB0E7` untuk Dashboard dan Goals, `#F5F7FA` untuk Insights.
- Hero Dashboard/Goals: `padding-top: env(safe-area-inset-top)` agar gradient naik sampai belakang status bar sistem. Insights: latar `--bg-app` sampai ujung atas.
- Elemen terbawah: `padding-bottom: calc(16px + env(safe-area-inset-bottom))`.

---

## 4. Breakpoint & Layout

| Breakpoint | Lebar | Perilaku |
|---|---|---|
| base | <640 | 1 kolom, `--page-x:16px`, gap 12px. **Ini desain referensi.** |
| `sm` | ≥640 | padding 24px; konten max-width 640px, center |
| `md` | ≥768 | Dashboard 2 kolom (kiri: balance + income/expense, kanan: spending overview). Insights: insight card di atas, suggestion 2 kolom. Goals: goal item 2 kolom |
| `lg` | ≥1024 | Sidebar kiri 240px **[EKSTENSI]** (ikon + label, gaya sama) + konten max-width 1120px, grid 12 kolom |
| `xl` | ≥1280 | Hanya melebarkan gutter; konten tetap max 1120px |

Aturan performa layout:
- CSS Grid/Flex + container query untuk kartu; tanpa `resize` listener.
- Tinggi chart: 160px (base) → 220px (md) → 260px (lg).
- Gradient hero hanya di band atas (±380px mobile; di `lg` jadi banner atas, bukan latar seluruh halaman).
- Daftar panjang: `content-visibility: auto; contain-intrinsic-size`; virtualisasi hanya bila >100 item.
- Gambar tidak menampilkan tab bar. Navigasi minimal: tombol sparkles (Dashboard) → `/insights`; tombol hexagon → pengaturan. Bottom tab bar 3 item (Home, Insights, Goals) = **[EKSTENSI]** opsional: putih, radius atas 24px, ikon outline 24px, aktif `--primary-500`, tinggi 64px + safe-area.

---

## 5. Spesifikasi Layar

### 5.1 Dashboard (Home) — layar kiri
Latar `--hero-gradient`, memudar ke `--bg-app` di sekitar tengah kartu Total Balance. Halaman scroll vertikal (konten terpotong di bawah pada gambar → baris kategori lanjut).

1. **Header** (teks putih): kiri "Andrea Scarano" (`name`); kanan 2 tombol bulat, gap 8px:
   - IconButton putih 48px, ikon `Sparkles` outline `--primary-500` → `/insights`.
   - Avatar 48px bulat, border putih 2px (placeholder: inisial bila foto kosong).
2. **Sapaan**: "Good morning" (`display`, putih) + "Here's your financial overview" (16–17px, putih ±85%). Sapaan mengikuti waktu **[EKSTENSI kecil]**.
3. **Kartu Total Balance** (putih, `--r-xl`, padding 16, `--shadow-card`):
   - Baris atas: "Total Balance" (`label`, muted) kiri; **Pill** kanan "Sep +19%" + `ChevronDown`, bg `--pink-100`, teks `--pink-text`, tinggi 32px. Tap → bottom-sheet (mobile) / popover (≥md).
   - Nilai: "$2,480" (`value-xl`) + **Badge** "-3%" (bg `--red-100`, teks `--red-500`, 13px/600, tinggi 28px, radius penuh) di kanan nilai, sejajar baseline.
   - **Chart area** (§8.1) di bawahnya; label "Spending" (muted, 14px) overlay kiri-tengah chart. Tanpa sumbu/legenda.
4. **Baris 2 kartu** (grid 2 kolom, gap 12): Income & Expense. Tiap kartu bg `--bg-surface`, `--shadow-soft`, `--r-lg`, padding 16, tinggi ±130px:
   - Kiri-atas: IconCircle 40px (`--icon-neutral-bg`, ikon `CircleDollarSign` `--icon-neutral`) + label ("Income"/"Expense", `label`).
   - Kanan-atas: ikon `ArrowUpRight` 16px, muted (tombol ke detail).
   - Bawah: nilai `value-xl` ("$3,200" / "$720"), rata kiri, menempel ke dasar kartu.
5. **Section "Spending Overview"** (`section`) lalu daftar baris kategori (gap 12).
   - **Baris kategori** (bg `--bg-surface`, `--shadow-soft`, `--r-md`, tinggi ±68px, padding 12/16): IconCircle 40px (tint 100 + ikon 500) → nama (`body` 500) → **TickProgress** fleksibel → persen (`label`, text-strong, rata kanan, lebar tetap 40px).
   - Credit 32% (ungu), Transport 18% (oranye); kategori berikutnya memakai palet §3, ulang bila kurang.

### 5.2 AI Insights — layar tengah
Latar `--bg-app`, **tanpa** gradient hero.

1. **Header**: "AI Insights" (`title`) kiri; kanan IconButton 48px putih, ikon hexagon-bulat `--primary-500`.
2. **Kartu Smart Money Insight** (`--r-xl`, bg gradient halus putih → `#F3F5F8`, padding 20, tinggi ±310px):
   - Baris: IconCircle 52px bg `--primary-500`, ikon putih `Banknote` + label "Smart Money Insight" (18px, 400).
   - Headline (`headline`): "You spent 18% more on food this month."
   - Deskripsi (`body`, muted): "You can save $420/month by adjusting 2 categories."
   - **Button primary** "View details" (pill, bg `--primary-500`, teks putih 16px/500, tinggi 48px, padding-x 24, **lebar mengikuti isi**).
3. **Section "AI Suggestions"** + daftar item (gap 12). Item (bg putih, `--r-md`, tinggi ±80px, padding 12/16, `--shadow-soft`): IconCircle 44px → blok teks (judul `body` 500; subteks `caption` muted) → `ChevronRight` 20px muted. Satu baris = satu tap target.

   | Judul | Subteks | Warna | Ikon (lucide) |
   |---|---|---|---|
   | Cancel unused subscription | Save $12/month | merah | `CalendarPen` (fallback `CalendarCog`) |
   | Try bulk grocery shopping | Save $12/month | ungu | `ShoppingBag` |
   | Reduce food spending | Save $72/month | mint | `ConciergeBell` |
   | Review recurring bills | Save $… (isi dari mock) | biru `--primary` | `ReceiptText` |

   Daftar scroll ke bawah (terpotong di gambar).

### 5.3 Goals — layar kanan
1. **Hero** (±220px mobile): latar langit biru (`--hero-gradient` + awan lembut) + ilustrasi 3D karakter dengan objek melayang. "Goals" putih (`title`) kiri-atas; IconButton putih 48px (hexagon) kanan-atas.
   - Ilustrasi **harus aset sendiri/berlisensi**; jangan mereproduksi karakter gambar. Placeholder generik boleh. AVIF/WebP, `width/height` eksplisit, `fetchpriority="high"` (kandidat LCP halaman ini saja), `srcset` 480/768/1200w, ≤60KB varian mobile, `alt=""`.
2. **Kartu container** putih (`--r-xl`, margin-x 16, **menumpuk hero ±−28px**, padding 20, `--shadow-card`):
   - Judul "Build your dream life" (`display`).
   - **Goal item** (bg `--bg-muted`, `--r-lg`, padding 16, tinggi ±135px, gap 12):
     - Baris atas: IconCircle 40px tint (`ClipboardPen`) · nama (`body` 500) · persen kanan-atas (`label` 500, **warna sama dengan bar**).
     - Subteks "$1,200/ $5000" dari data (`caption`, muted) di bawah nama.
     - **TickProgress** lebar penuh, tinggi 32px.
     - Item 1 "Emergency Fund": pink. Item 2 "Travel to Japan": biru `--primary-500`.
   - **Button primary full-width** "+ Add Goal" (`Plus` 20px + teks, tinggi 56px, pill), margin-top 16.

---

## 6. Komponen (kontrak)

| Komponen | Props utama | Catatan |
|---|---|---|
| `Button` | `variant:'primary'`, `fullWidth`, `icon?` | tinggi 48 (inline) / 56 (full); radius penuh; `active:scale-[.98]` |
| `IconButton` | `icon`, `label` (aria), `tone:'onHero'\|'default'` | 48×48, bg putih, ikon `--primary-500` stroke 1.75 |
| `Card` | `radius:'xl'\|'lg'\|'md'`, `tone:'surface'\|'muted'` | tanpa border; bayangan lembut |
| `Pill` | `tone:'pink'`, `iconRight?` | tinggi 32 |
| `Badge` | `tone:'red'` | tinggi 28, angka bertanda (+/−) |
| `IconCircle` | `size:40\|44\|52`, `tone` | bg tint-100, ikon 500; ikon = 50% diameter |
| `TickProgress` | `value` (0–100), `color`, `height=32` | §8.2 |
| `ListRow` | `leading`, `title`, `subtitle?`, `trailing` | satu `<button>`/`<a>` bila bisa ditap |
| `SpendingAreaChart` | `points:number[]` | §8.1 |

---

## 7. Ikon

Outline, stroke 1.75–2px, ujung bulat, grid 24px (di IconCircle 20–22px).

| Konteks | Ikon |
|---|---|
| Pengaturan (hexagon-bulat) | **custom SVG** (heksagon + lingkaran tengah); fallback `Settings` |
| AI | `Sparkles` |
| Income/Expense | `CircleDollarSign` |
| Detail | `ArrowUpRight` |
| Credit | `CreditCard` |
| Transport | `Truck` |
| Food | `ConciergeBell` |
| Goal | `ClipboardPen` |
| Cancel subscription | `CalendarPen` |
| Smart Money | `Banknote` |

Bila nama ikon tidak ada pada versi `lucide-react` terpasang, perbarui paket ke versi terbaru; jangan memilih ikon yang artinya berbeda.

---

## 8. Implementasi Khusus

### 8.1 Chart "Spending" (area sparkline bertekstur)
Tujuan: garis pink bergerigi, area gradient bertekstur grid halus, tekstur **tidak melar** saat lebar berubah.

Struktur (satu wrapper `relative`, tinggi dari §4):
1. **Layer area (div + CSS)**: latar gradient vertikal pink 25% → transparan **ditambah tekstur grid** dengan sel ±6px:
   ```css
   .area{position:absolute;inset:0;
     background:
       repeating-linear-gradient(90deg, color-mix(in srgb,var(--pink-500) 10%,transparent) 0 1px, transparent 1px 6px),
       repeating-linear-gradient(0deg,  color-mix(in srgb,var(--pink-500) 10%,transparent) 0 1px, transparent 1px 6px),
       linear-gradient(180deg, color-mix(in srgb,var(--pink-500) 25%,transparent), transparent);
     clip-path:url(#area-clip);}
   ```
2. **clipPath SVG berkoordinat ternormalisasi**: `<svg width="0" height="0"><clipPath id="area-clip" clipPathUnits="objectBoundingBox"><path d="…"/></clipPath></svg>`. Path dihitung dari data dengan x dan y dibagi lebar/tinggi (0–1), tertutup ke dasar. Karena clip hanya memotong bentuk, tekstur grid tetap seragam di semua lebar.
3. **Layer garis (SVG)**: `<svg viewBox="0 0 1 1" preserveAspectRatio="none">` berisi satu `<path>` garis, `stroke: var(--pink-500)`, `stroke-width: 2`, `vector-effect: non-scaling-stroke`, `stroke-linejoin: round`, `fill: none`.
4. Tanpa sumbu, titik, atau tooltip default. Tooltip tap/hover = **[EKSTENSI]** (lazy).
5. Data bergerigi (smoothing sangat ringan atau tanpa), tren naik tajam di ujung kanan. Downsample ≤120 titik (bucket-average/LTTB), path di-`useMemo`.
6. A11y: `role="img"` + `aria-label` ringkas; tabel data tersembunyi opsional.

Generator data mock (deterministik, di `lib/series.ts`): seed tetap, 120 titik; bagian awal berfluktuasi di sekitar 35–55% tinggi dengan noise ±8%, turun di sekitar 60% panjang, lalu naik tajam ke ±90% di 92% panjang dan turun sedikit di ujung. Tujuannya meniru bentuk gambar, bukan angka nyata.

### 8.2 TickProgress (bar garis vertikal)
- Tampilan "barcode": tick vertikal tipis lebar `--tick-w` (1.5px), pitch `--tick-pitch` (3px), tinggi 32px. Ukur ulang pitch dari `goals.png` dan `home.png` bila terlihat tidak sama, lalu ubah token saja.
- Terisi = warna penuh; sisa = warna sama opacity ±15%.
- Satu elemen, tanpa N elemen DOM. **Jangan memakai `scaleX`** pada elemen bergradient (akan melar tick). Pakai pemotongan:
  ```css
  .tick{position:relative;height:32px;border-radius:2px;overflow:hidden}
  .tick::before,
  .tick>i{content:"";position:absolute;inset:0;
    background:repeating-linear-gradient(90deg,var(--c) 0 var(--tick-w),transparent var(--tick-w) var(--tick-pitch))}
  .tick::before{opacity:.15}
  .tick>i{clip-path:inset(0 calc((1 - var(--p)) * 100%) 0 0);
    transition:clip-path .4s cubic-bezier(.2,.8,.2,1)}
  @media (prefers-reduced-motion:reduce){.tick>i{transition:none}}
  ```
  `--p` = 0–1, `--c` = warna kategori. Tick terakhir boleh terpotong sebagian (maks 1,5px), dapat diterima.
- A11y: `role="progressbar"`, `aria-valuenow/min/max`, label.

### 8.3 Hero Goals
Lazy-chunk bersama halaman Goals; tidak dimuat di Dashboard/Insights. Awan = SVG inline atau bagian gambar; tanpa blur/backdrop-filter.

---

## 9. Data, Format, Kebenaran Konten

### 9.1 Aturan
- Uang: `Intl.NumberFormat(locale, {style:'currency', currency})`; locale/mata uang dari setting. `$` di gambar hanya contoh.
- Persen: `Intl.NumberFormat(..., {style:'percent'})` atau `Math.round`.
- **Total Balance = Income − Expense.**
- Badge "-3%" = perubahan Total Balance vs periode sebelumnya; Pill "Sep +19%" = bulan terpilih + perubahan vs bulan sebelumnya. Negatif merah; positif hijau **[EKSTENSI]**.
- Persen kategori Spending Overview = bagian dari total Expense periode.
- **Persen goal = tersimpan / target, dihitung, tidak di-hardcode.**
- Typo gambar "Emergency Found" → **"Emergency Fund"**.
- Teks AI Insights dari aturan lokal atau layanan AI; render awal tidak boleh bergantung pada keduanya (skeleton lalu isi).
- Semua teks lewat i18n (`en` default, siapkan `id`).

### 9.2 Alasan data mock berbeda dari gambar
Gambar menulis "$1,200/ $5000" tetapi persen 28% dan 32% (tidak konsisten secara matematis). Mock di bawah menghasilkan **persen yang sama dengan gambar (28% dan 32%)** dengan subteks yang konsisten.

### 9.3 Data mock (`src/mocks/`)
```ts
export const user = { name: 'Andrea Scarano', avatar: null /* placeholder inisial */ };

export const summary = {
  month: 'Sep', monthChange: 0.19,      // pill "Sep +19%"
  income: 3200, expense: 720,           // balance = 2480 (diturunkan)
  balanceChange: -0.03,                 // badge "-3%"
};

export const categories = [             // total = 100% dari expense
  { key: 'credit',    label: 'Credit',    pct: 0.32, tone: 'purple', icon: 'CreditCard' },
  { key: 'transport', label: 'Transport', pct: 0.18, tone: 'orange', icon: 'Truck' },
  { key: 'food',      label: 'Food',      pct: 0.24, tone: 'mint',   icon: 'ConciergeBell' },
  { key: 'bills',     label: 'Bills',     pct: 0.14, tone: 'blue',   icon: 'ReceiptText' },
  { key: 'other',     label: 'Others',    pct: 0.12, tone: 'pink',   icon: 'CircleDollarSign' },
];

export const insight = {
  headline: 'You spent 18% more on food this month.',
  detail: 'You can save $420/month by adjusting 2 categories.',
};

export const suggestions = [
  { title: 'Cancel unused subscription', save: 12, tone: 'red',    icon: 'CalendarPen' },
  { title: 'Try bulk grocery shopping',  save: 12, tone: 'purple', icon: 'ShoppingBag' },
  { title: 'Reduce food spending',       save: 72, tone: 'mint',   icon: 'ConciergeBell' },
  { title: 'Review recurring bills',     save: 30, tone: 'blue',   icon: 'ReceiptText' },
];

export const goals = [                  // persen dihitung: 1400/5000 = 28%, 1600/5000 = 32%
  { name: 'Emergency Fund', saved: 1400, target: 5000, tone: 'pink' },
  { name: 'Travel to Japan', saved: 1600, target: 5000, tone: 'blue' },
];
```

---

## 10. Interaksi, State, Motion

- Tap target ≥44×44px. Hover hanya di `@media (hover:hover)`.
- Press: `active:scale-[.98]` + opacity .95, 100ms.
- Fokus: `focus-visible:ring-2 ring-[--primary-500] ring-offset-2`.
- Loading: skeleton (blok `--bg-muted`, shimmer `transform`-only) untuk balance, baris kategori, suggestion, goal. Kosong: teks singkat + tombol aksi (Goals kosong → "Add Goal").
- Error: pesan inline di kartu terkait + "Retry"; jangan modal.
- Motion: hanya `transform`, `opacity`, dan `clip-path` TickProgress (area kecil); durasi 150–250ms (tick 400ms sekali), easing `cubic-bezier(.2,.8,.2,1)`. Hormati `prefers-reduced-motion: reduce`.
- Transisi halaman: fade 150ms saja.

---

## 11. Performa (wajib)

- Target (Android menengah, 4G): LCP <2.5s, CLS <0.1, INP <200ms. Chunk per rute.
- Tanpa `backdrop-filter`, `filter: blur()`, `box-shadow` besar bertumpuk, atau animasi `width/height/top/left`.
- Gambar AVIF/WebP, `width/height`, `loading="lazy"` kecuali LCP. Font: 1 variable font, preload.
- Hindari re-render: komponen kartu `memo`, data chart `useMemo`, `key` stabil.
- Reservasi tinggi (skeleton/`aspect-ratio`) untuk mencegah CLS.
- Tanpa library tanggal/chart/animasi; pakai `Intl` bawaan.
- Perangkat besar: kode sama; gunakan `@media`/container query, bukan `matchMedia` + render kondisional yang memuat komponen berbeda.

---

## 12. Aksesibilitas

- Putih di atas `--primary-500` (#0DB1E8) ≈ 2.5:1 (di bawah AA untuk teks kecil). Pertahankan demi kesesuaian visual; teks pada Button/hero ≥16px/500. Sediakan token opsional `--primary-600: #0779A8` (≥4.5:1) bila audit A11y diminta.
- Warna bukan satu-satunya penanda; persen/angka selalu berupa teks.
- Semua IconButton punya `aria-label`. Hierarki heading benar (`h1` judul halaman, `h2` section).
- Zoom teks 200% tanpa overflow horizontal.
- Mode gelap di luar lingkup (token memungkinkan penambahan nanti).

---

## 13. QA Visual Terukur (wajib)

Buat `tests/visual/compare.spec.ts` (Playwright + `pixelmatch`/`pngjs`):

1. Viewport **390×844**, `deviceScaleFactor: 2`, `reducedMotion: 'reduce'`, data dari `src/mocks/`.
2. Tunggu font dan animasi selesai; screenshot 3 rute: `/`, `/insights`, `/goals` ke `tests/visual/out/`.
3. Skala crop referensi (`docs/reference/*.png`) ke lebar 390 dan buang area chrome (status bar atas ±44px, home indicator bawah ±24px, kelengkungan sudut) pada kedua gambar. Bandingkan hanya tinggi yang sama (referensi terpotong di bawah).
4. Hasilkan **gambar berdampingan** (referensi | hasil | diff) ke `tests/visual/out/side-by-side-*.png`. Agen wajib membuka gambar ini dan memeriksa secara visual.
5. Metrik panduan: persentase piksel berbeda ≤ **20%** per layar (toleransi tinggi karena foto avatar, ilustrasi 3D, dan anti-aliasing font berbeda). Metrik hanyalah penanda; keputusan akhir dari pemeriksaan visual tiap elemen pada daftar §14.
6. Jika melebihi ambang atau ada elemen tidak cocok: perbaiki token/komponen, ulangi. Maksimal 3 iterasi per layar, setelah itu laporkan selisih tersisa ke pengguna.

---

## 14. Urutan Kerja untuk AI Agent

1. Verifikasi §1 (referensi ada; bila tidak, minta pengguna). Buka ketiga gambar.
2. Pilih dan kunci font (§3.1). Sampel warna (§3 catatan verifikasi). Ukur pitch tick (§8.2).
3. Buat `tokens.css`, font, reset, `index.html` (viewport-fit, theme-color).
4. Bangun primitif §6 (Button, IconButton, Card, Pill, Badge, IconCircle, TickProgress, ListRow).
5. Bangun `SpendingAreaChart` (§8.1) + `lib/series.ts`.
6. Susun mock data (§9.3) dan 3 halaman (§5) pada 390px.
7. Jalankan QA §13 per layar; perbaiki.
8. Tambah breakpoint §4 (sm → xl).
9. Skeleton/empty/error + a11y.
10. Jalankan checklist §15 dan laporkan hasil ke pengguna.

## 15. Checklist Penerimaan

- [ ] `docs/reference/*.png` dibuka dan dibandingkan; side-by-side dibuat untuk 3 layar.
- [ ] Tidak ada bingkai ponsel/status bar/home indicator/latar abu presentasi di UI.
- [ ] Pada 390px: urutan, warna, radius, dan hierarki teks sama dengan gambar (toleransi ±4px; tinggi elemen ±10% sesuai §3.2).
- [ ] Font terpilih tercatat di `FONT_TERPILIH`; angka uang memakai `tabular-nums`.
- [ ] Ikon sesuai §7 (cloche, truk, kalender-pensil).
- [ ] TickProgress memakai `clip-path` (bukan `scaleX`); tick tidak melar; 1 elemen DOM.
- [ ] Chart: tekstur grid seragam di lebar 320–1440px (tidak melar); garis 2px tetap.
- [ ] 3 layar tersedia, semua nilai dari data; Balance = Income − Expense; persen goal dihitung (28% dan 32% dari mock §9.3).
- [ ] "Emergency Fund" benar; angka tidak konsisten dari gambar tidak disalin.
- [ ] `viewport-fit=cover`, `theme-color` per rute, gradient hero naik ke belakang status bar.
- [ ] Tidak ada overflow horizontal di 320–1440px.
- [ ] Lighthouse mobile: Performance ≥90, A11y ≥95.
- [ ] Tidak ada hex di komponen; semua dari token.
- [ ] Tidak ada library chart; hero hanya dimuat di Goals.
- [ ] `prefers-reduced-motion` dihormati; target sentuh ≥44px.
