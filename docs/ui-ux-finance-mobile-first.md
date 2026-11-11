---
name: ui-ux-finance-mobile-first
description: Spesifikasi visual NORMATIF mobile-first untuk proyek personal-expense (Dashboard, AI Insights, Goals + halaman lain). Hasil akhir harus semirip mungkin dengan gambar referensi. Pakai saat membangun atau me-reskin tampilan.
---

# SKILL: UI/UX Finance App — Mobile First (v3, NORMATIF)

## 0. Status & Prioritas Sumber

1. **Dokumen ini NORMATIF untuk semua hal visual**: warna, tipografi, radius, spacing, ikon, layout, chart, tick bar. Ini menggantikan desain teal lama (`--primary: oklch(0.51 0.1 185)`).
2. **Functional spec v5 tetap sumber kebenaran untuk data, fitur, rute, API, dan perilaku.** Jangan menghapus fitur spec v5 yang tidak ada di gambar (Master Income/Expense/Budgeting, Transaction, Closing, dst.). Tampilkan dengan bahasa visual yang sama (kartu putih, radius §3, IconCircle, tick bar, tombol pill biru).
3. **Gambar referensi menang atas teks dokumen** pada urusan visual. Bila bertentangan, ikuti gambar lalu perbarui dokumen.
4. **Semua angka di dokumen ini sudah diukur dari gambar** (basis lebar 390px). Agen **tidak boleh berhenti** hanya karena `docs/reference/*.png` tidak ada: kerjakan dari angka di sini, lalu minta pengguna membandingkan screenshot hasil di akhir. Bila file ada, pakai untuk verifikasi (§13).
5. Layar di gambar (kiri→kanan): **Dashboard (Home)**, **AI Insights**, **Goals**.
6. **Migrasi dari teal**: ubah token di `web/src/styles/index.css` ke nilai §3 (pemetaan shadcn di §3.4). Tidak boleh tersisa warna teal. Komponen Radix/shadcn boleh dipertahankan untuk perilaku & aksesibilitas, tetapi gayanya wajib di-override mengikuti token ini.
7. Tiap layar adalah **re-skin halaman yang sudah ada** (Dashboard = Summary/Dashboard). Data dari API sungguhan; `src/mocks/` (§9.3) hanya untuk test/Storybook/fallback.

## 1. Aturan Emas

1. **Mobile-first**: gaya dasar untuk 360–430px; `sm:/md:/lg:` hanya menambah layout.
2. **Replikasi hanya UI aplikasi.** JANGAN buat: bingkai ponsel, status bar "9:41", ikon sinyal/wifi/baterai, home indicator, latar abu presentasi, bayangan bingkai. Pakai `env(safe-area-inset-*)` (§3.3).
3. **Perangkat besar = layout berbeda, bukan efek lebih berat.** Komponen/warna/animasi sama.
4. **Performa di atas dekorasi.** Gradient/tekstur dengan CSS/SVG ringan.
5. Jangan menambah elemen visual yang tidak ada di gambar, kecuali bertanda **[EKSTENSI]**.
6. Jangan menyalin teks gambar yang salah: "Emergency Found" → **"Emergency Fund"**; persen goal dihitung dari data (§9).
7. Dilarang memakai warna/ukuran "kira-kira" di komponen. Semua dari token §3 dan tabel dimensi §3.2.

## 2. Referensi Gambar (opsional, untuk verifikasi)

Simpan gambar asli di `docs/reference/reference-full.png`. Untuk file **1024×768** (koordinat dikali `lebar/1024` bila ukuran lain):

```bash
cd docs/reference
magick reference-full.png -crop 283x612+57+60  home.png
magick reference-full.png -crop 283x612+371+97 insights.png
magick reference-full.png -crop 283x612+685+60 goals.png
```

Abaikan saat membandingkan: bingkai ponsel, status bar, home indicator, foto avatar, ilustrasi 3D karakter. Fokus: tata letak, warna, radius, tipografi, ikon, tick bar, chart.

## 3. Design Tokens

Tulis sebagai CSS variables, petakan ke Tailwind (`@theme`). Komponen hanya memakai token (tanpa hex).

```css
:root {
  /* Brand */
  --primary-500:#0DB1E8; --primary-400:#3CC4F0; --primary-300:#8ED8F3; --primary-100:#DFF3FB;
  /* Neutral */
  --bg-app:#F5F7FA; --bg-surface:#FFFFFF; --bg-muted:#F1F3F7;
  --text-strong:#0F172A; --text-muted:#8A94A6; --text-faint:#A7AFBD;
  --icon-neutral-bg:#ECEFF2; --icon-neutral:#5B6475;
  /* Kategori */
  --pink-500:#E24A8D;  --pink-100:#FCE8F0; --pink-text:#E8709F;
  --red-500:#E5484D;   --red-100:#FDECEC;
  --purple-500:#8B5CF6;--purple-100:#EFE9FB;
  --orange-500:#F28C3A;--orange-100:#FDEEE2;
  --mint-500:#19C3A6;  --mint-100:#DDF6F0;
  --chart-line:#D6407F;
  /* Hero gradient (Dashboard). Tinggi band ±360px dari atas halaman */
  --hero-gradient:linear-gradient(180deg,#0DB1E8 0%,#2DBDEC 35%,#8BD7F3 60%,#D3EDF8 85%,var(--bg-app) 100%);
  /* Hero langit Goals */
  --sky-gradient:linear-gradient(180deg,#1FB5EA 0%,#5CC8F0 55%,#C4E8F7 100%);
  /* Radius */
  --r-xl:30px;  /* balance, insight, container Goals */
  --r-lg:24px;  /* Income/Expense, goal item */
  --r-md:22px;  /* baris spending & suggestion */
  --r-full:9999px;
  /* Shadow sangat lembut */
  --shadow-card:0 8px 24px rgba(15,23,42,.06);
  --shadow-soft:0 2px 8px rgba(15,23,42,.04);
  /* Spacing */
  --page-x:16px; --gap:12px; --gap-list:8px;
  /* Tick */
  --tick-w:1.5px; --tick-pitch:3px;
}
```

Badge "-3%": bg `--red-100`, teks `--red-500`. Pill bulan: bg `--pink-100`, teks `--pink-text`. Latar kartu putih di atas `--bg-app` hanya dibedakan oleh bayangan lembut, tanpa border.

**Token halaman masuk (revisi 2026-11-11, `docs/revisi-tampilan-login.png`)** — keluarga
`--login-*` terpisah, karena halaman masuk punya latar sendiri (laut malam / langit pucat)
yang tidak cocok dengan `--bg-app`. Semua token ditulis ganda: nilai terang di `:root`, nilai
gelap di `.dark` (`web/src/styles/index.css`).

| Token | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `--login-bg` | gradien `#F4F9FE→#DCEEFC` | gradien `#081225→#0D1F3D` | latar halaman |
| `--login-wave-top` / `--login-wave-top-deep` | `#B3E0FA` / `#8ECBF0` | `#2EC5F0` / `#1668A8` | ombak atas: gumpalan cyan kiri-atas + lens biru pekat kanan-atas |
| `--login-wave-top-deep-dark` | `#6BB8E8` | `#0F4F85` | gradasi ujung lens biru pekat |
| `--login-wave-bottom-a` / `--login-wave-bottom-b` | `#9FD8F7` / `#C9E9FB` | `#1B6FD4` / `#0D8AD6` | gelombang bawah |
| `--login-title` / `--login-title-accent` | `#0F172A` / `#0DB1E8` | `#FFFFFF` / `#22C8F5` | judul & kata aksen |
| `--login-subtitle` / `--login-label` | `#5B6B80` / `#0F172A` | `#9FB3C8` / `#FFFFFF` | subjudul & label form |
| `--login-input-bg` / `--login-input-border` | `#FFFFFF` / `#E3EBF3` | `#16233F` / `#1F3352` | isi input |
| `--login-placeholder` | `#64748B` | `#7C8BA3` | placeholder input |
| `--login-panel-bg` / `--login-panel-border` | `#FFFFFF` / `#E3EBF3` | `transparent` / `transparent` | kartu form (hanya mode terang) |
| `--login-divider` / `--login-link` | `#D8E3EC` / `#0DB1E8` | `#24406B` / `#22C8F5` | garis pembatas & tautan |
| `--login-icon-card` / `--login-icon-glow` | `#FFFFFF` / cyan 35% | `#FFFFFF` / cyan 45% | kartu ikon aplikasi |
| `--login-cta-from` / `--login-cta-to` / `--login-cta-glow` | `#16C4F8` / `#0EA5E9` | sama | tombol utama |

Utility turunan: `@utility login-field` (warna isi input + placeholder) dan
`@utility login-cta` (gradasi tombol + glow). Komponen tidak boleh memakai hex literal.

### 3.1 Tipografi

**Font terkunci: Plus Jakarta Sans** (variable, subset latin). Pasang dengan `@fontsource-variable/plus-jakarta-sans`, `font-display: swap`, preload. Fallback `system-ui, sans-serif`. Tidak perlu halaman uji font. Angka uang: `font-variant-numeric: tabular-nums`.

| Token | px / line | Weight | Dipakai untuk |
|---|---|---|---|
| display | 32/38 | 600 | "Good morning" |
| page-title | 22/28 | 500 | "AI Insights", "Goals", nama user di header |
| card-title | 28/34 | 700 | "Build your dream life" |
| value-xl | 34/40 | 700 | Total Balance, Income, Expense |
| headline | 24/36 | 600 | "You spent 18% more on food this month." |
| section | 19/26 | 500 | "Spending Overview", "AI Suggestions" |
| insight-label | 18/24 | 400 | "Smart Money Insight" |
| row-title | 15/22 | 500 | nama baris kategori/suggestion/goal |
| body-muted | 15/24 | 400 | deskripsi insight |
| label | 14/20 | 400 | "Total Balance", "Income", "Expense" |
| percent | 15/20 | 500 | persen kategori & goal |
| hero-sub | 16/22 | 400 | "Here's your financial overview" (putih 85%) |
| caption | 12/16 | 400 | "Save $12/month", "$1,400 / $5,000" |

Skala besar: `display/page-title/card-title/value-xl` boleh naik via `clamp()` maksimum +20% di `lg`. Teks lain tetap.

### 3.2 Dimensi (basis 390px; toleransi ±4px)

| Elemen | Ukuran |
|---|---|
| Padding halaman kiri/kanan | 16 |
| IconButton header (putih bulat) | 50×50, gap antar-tombol 8 |
| Avatar header | 50×50, border putih 2 |
| Kartu Total Balance | tinggi 240, padding 16 |
| Pill bulan | tinggi 30, lebar ±109 |
| Badge persen | tinggi 30, gap 8 dari nilai |
| Kartu Income / Expense | tinggi 131, lebar (358−12)/2, padding 14, gap 12 |
| IconCircle: income/expense 36, spending 36, goal 36, suggestion 40, insight 52 | ikon = 50% diameter |
| Baris Spending | tinggi 72, padding 12/14, gap antar-baris 8 |
| Kartu Smart Money Insight | tinggi 310, padding 16 |
| Tombol "View details" | tinggi 46, padding-x 24, lebar mengikuti isi |
| Baris AI Suggestion | tinggi 84, padding 12/15, gap 8 |
| Container Goals | padding 20 (atas) / 16 (sisi, bawah) |
| Goal item | tinggi 134, padding 14/16, gap antar-item 16 |
| Tombol "+ Add Goal" | tinggi 60, penuh |
| TickProgress | tinggi 32 (goal) / 30 (spending) |

Ritme vertikal (tidak termasuk status bar sistem):

- **Header semua layar**: `padding-top: calc(env(safe-area-inset-top) + 22px)`, tinggi 50, lalu jarak 24 ke kartu pertama (Insights/Goals) atau 28 ke sapaan (Dashboard).
- **Dashboard**: header → 28 → "Good morning" (38) → 4 → sub (22) → 24 → Balance 240 → 12 → Income/Expense 131 → 28 → judul section (26) → 16 → baris (72, gap 8).
- **Insights**: header → 24 → insight card 310 → 28 → judul section → 16 → baris (84, gap 8).
- **Goals**: hero tinggi `calc(env(safe-area-inset-top) + 276px)`; container menumpuk hero **−28px** → judul (pt 20, lh 34) → 32 → goal item → 16 → goal item → 28 → tombol → 16 padding bawah. Setelah container: padding bawah halaman 24 + safe-area.

Isi **Insight card**: padding 16 → baris icon+label (52) → 18 → headline 2 baris (72) → 18 → deskripsi 2 baris (48) → 24 → tombol 46 → 16.

### 3.3 Safe area & status bar
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- `<meta name="theme-color">` per rute (satu efek ringan): `#0DB1E8` untuk Dashboard & Goals, `#F5F7FA` untuk Insights.
- Hero Dashboard/Goals naik sampai belakang status bar sistem (gradient/sky mulai dari y=0). Insights: latar `--bg-app` sampai ujung atas.
- Elemen terbawah: `padding-bottom: calc(16px + env(safe-area-inset-bottom))`.

### 3.4 Pemetaan variabel shadcn (di `web/src/styles/index.css`)
```css
:root{
  --background:#F5F7FA; --foreground:#0F172A;
  --card:#FFFFFF; --card-foreground:#0F172A; --popover:#FFFFFF; --popover-foreground:#0F172A;
  --primary:#0DB1E8; --primary-foreground:#FFFFFF;
  --secondary:#F1F3F7; --secondary-foreground:#0F172A;
  --muted:#F1F3F7; --muted-foreground:#8A94A6;
  --accent:#DFF3FB; --accent-foreground:#0F172A;
  --destructive:#E5484D; --border:#E8ECF1; --input:#E8ECF1; --ring:#0DB1E8;
  --radius:22px;
}
```

## 4. Stack & Struktur

- Stack proyek: Vite + React + TypeScript + Tailwind (jangan ganti). Ikon `lucide-react` (impor per-ikon). Tanpa library chart/animasi/tanggal; pakai `Intl`.
- Routing code-split (`React.lazy`) per halaman; Dashboard `/`, Insights `/insights`, Goals `/goals`. Pakai rute yang sudah ada bila ada.

```
src/
  styles/tokens.css            # §3
  components/ui/               # Button, IconButton, Card, Pill, Badge, TickProgress, IconCircle, ListRow
  components/charts/           # SpendingAreaChart.tsx
  features/dashboard|insights|goals/
  lib/format.ts  lib/series.ts
  mocks/  i18n/ (en default, id)
```

## 5. Breakpoint & Layout

| Breakpoint | Perilaku |
|---|---|
| base (<640) | 1 kolom, `--page-x:16px`. **Ini desain referensi.** |
| `sm` ≥640 | padding 24; konten max-width 640 center |
| `md` ≥768 | Dashboard 2 kolom (kiri balance + income/expense, kanan spending). Insights: insight card atas, suggestion 2 kolom. Goals: goal item 2 kolom |
| `lg` ≥1024 | Sidebar kiri 240px **[EKSTENSI]**, konten max 1120px |
| `xl` ≥1280 | Hanya melebarkan gutter |

- Tinggi chart: 170 (base) → 220 (md) → 260 (lg). Gradient hero hanya band atas (±360px; di `lg` jadi banner atas).
- Navigasi: gambar tidak menampilkan tab bar. Tombol sparkles (Dashboard) → `/insights`; tombol hexagon → pengaturan. **[EKSTENSI] bottom tab bar 3 item** (Home, Insights, Goals) aktif secara default agar Goals dapat dijangkau: putih, radius atas 24, ikon outline 24, aktif `--primary-500`, tinggi 64 + safe-area, tanpa label tebal. Tab bar tidak mengubah ukuran/ritme konten di atas.

## 6. Spesifikasi Layar

### 6.1 Dashboard (Home)
Latar `--hero-gradient`, memudar ke `--bg-app`.

1. **Header** (putih): kiri nama user (`page-title`); kanan IconButton putih 50 dengan ikon `Sparkles` outline `--primary-500` (→ `/insights`) + avatar 50 (placeholder inisial).
2. **Sapaan**: "Good morning" (`display`, putih) + "Here's your financial overview" (`hero-sub`, putih 85%). Sapaan mengikuti waktu **[EKSTENSI kecil]**.
3. **Kartu Total Balance** (putih, `--r-xl`, `--shadow-card`, `overflow:hidden`):
   - Baris atas: "Total Balance" (`label`, muted) kiri; **Pill** kanan "Sep +19%" + `ChevronDown` 14px (bg `--pink-100`, teks `--pink-text`, tinggi 30). Tap → bottom-sheet (mobile) / popover (≥md).
   - Nilai "$2,480" (`value-xl`), margin-top 12, **Badge** "-3%" di kanan nilai (sejajar tengah vertikal).
   - **Chart** (§8.1): absolute, `left/right: 8px`, `bottom: 16px`, tinggi 170. Puncak garis naik hingga sejajar baris nilai di sisi kanan (±62px dari atas kartu). Label "Spending" (`label`, muted) overlay di `left:16px; top:142px`. Tanpa sumbu/legenda.
4. **Income & Expense** (grid 2 kolom, gap 12): kartu putih `--shadow-soft`, `--r-lg`, padding 14, tinggi 131. Kiri-atas IconCircle 36 (`--icon-neutral-bg`, ikon `CircleDollarSign` `--icon-neutral`) + label (gap 10); kanan-atas `ArrowUpRight` 16 muted; nilai `value-xl` rata kiri menempel dasar kartu.
5. **Spending Overview**: judul `section` lalu baris kategori.
   - Baris (putih, `--shadow-soft`, `--r-md`) berformat **grid**: `36px | 84px | 1fr | 40px` dengan gap 8 → IconCircle (tint-100 + ikon 500), nama (`row-title`, lebar kolom tetap agar tick bar semua baris **sejajar di kiri**), **TickProgress** (tinggi 30), persen (`percent`, rata kanan).
   - Credit 32% ungu, Transport 18% oranye; kategori berikutnya ikuti palet §3.

### 6.2 AI Insights
Latar `--bg-app`, tanpa gradient hero.

1. **Header**: "AI Insights" (`page-title`) kiri; IconButton putih 50 ikon hexagon-bulat `--primary-500` kanan.
2. **Kartu Smart Money Insight** (**putih polos**, `--r-xl`, `--shadow-card`): IconCircle 52 bg `--primary-500` + ikon `Banknote` putih, label "Smart Money Insight" (`insight-label`, muted-kuat, gap 12). Headline (`headline`, `--text-strong`). Deskripsi (`body-muted`). **Button primary** "View details" (pill, bg `--primary-500`, teks putih 16/500, tinggi 46).
3. **AI Suggestions**: judul `section` + baris (putih, `--r-md`, tinggi 84): IconCircle 40 → blok teks (`row-title` + `caption` muted) → `ChevronRight` 20 muted. Satu baris = satu tap target.

   | Judul | Subteks | Warna | Ikon |
   |---|---|---|---|
   | Cancel unused subscription | Save $12/month | merah | `CalendarPen` (fallback `CalendarCog`) |
   | Try bulk grocery shopping | Save $12/month | ungu | `ShoppingBag` |
   | Reduce food spending | Save $72/month | mint | `ConciergeBell` |
   | Review recurring bills | Save $30/month | biru `--primary` | `ReceiptText` |

### 6.3 Goals
1. **Hero** (tinggi `safe-top + 276`): `--sky-gradient` + awan lembut putih di sisi bawah kiri/kanan + ilustrasi di tengah bawah (tinggi ±190, karakter ±160). "Goals" (`page-title`, putih) kiri-atas; IconButton hexagon putih 50 kanan-atas.
   - **Ilustrasi**: slot `web/src/assets/goals-hero.avif|webp`. Pakai **aset milik sendiri/berlisensi**; jangan mereproduksi karakter dari gambar referensi. Bila aset belum ada, gunakan placeholder dari SVG orisinal (bola gradien, segitiga bulat, pensil, tablet outline, bintang kecil melayang di sekitar lingkaran avatar generik). Teknis: AVIF/WebP, `width/height` eksplisit, `fetchpriority="high"` (LCP halaman ini saja), `srcset` 480/768/1200w, ≤60KB varian mobile, `alt=""`.
2. **Container** (putih, `--r-xl`, `--shadow-card`, margin-x 16, menumpuk hero −28): judul "Build your dream life" (`card-title`, `--text-strong`), lalu **goal item** (bg `--bg-muted`, `--r-lg`):
   - Baris atas: IconCircle 36 (tint + `ClipboardPen`) · nama (`row-title`) dengan subteks `caption` di bawahnya · persen kanan-atas (`percent`, **warna sama dengan bar**).
   - TickProgress lebar penuh tinggi 32, **menempel dasar item** (padding bawah 14).
   - Item 1 "Emergency Fund" pink; item 2 "Travel to Japan" biru `--primary-500`.
3. **Button primary** "+ Add Goal" (`Plus` 20 + teks 16/500, tinggi 60, pill, penuh), margin-top 28.

## 7. Komponen (kontrak)

| Komponen | Props utama | Catatan |
|---|---|---|
| `Button` | `variant:'primary'`, `fullWidth`, `icon?` | pill; tinggi 46 (inline) / 60 (penuh); `active:scale-[.98]` |
| `IconButton` | `icon`, `label` (aria), `tone:'onHero'\|'default'` | 50×50, putih, ikon `--primary-500` stroke 1.75 |
| `Card` | `radius:'xl'\|'lg'\|'md'`, `tone:'surface'\|'muted'` | tanpa border |
| `Pill` | `tone`, `iconRight?` | tinggi 30 |
| `Badge` | `tone:'red'` | tinggi 30, angka bertanda |
| `IconCircle` | `size`, `tone` | bg tint-100, ikon 500 |
| `TickProgress` | `value` 0–100, `color`, `height` | §8.2 |
| `ListRow` | `leading`, `title`, `subtitle?`, `trailing` | satu `<button>`/`<a>` |
| `SpendingAreaChart` | `points:number[]` | §8.1 |

## 8. Ikon

Outline, stroke 1.75, ujung bulat, grid 24 (di IconCircle 18–22).

| Konteks | Ikon |
|---|---|
| Pengaturan | **custom SVG hexagon-bulat** (di bawah); fallback `Settings` |
| AI | `Sparkles` |
| Income/Expense | `CircleDollarSign` |
| Detail | `ArrowUpRight` |
| Credit / Transport / Food | `CreditCard` / `Truck` / `ConciergeBell` |
| Goal | `ClipboardPen` |
| Smart Money | `Banknote` |

```html
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10.2 3.3a3.6 3.6 0 0 1 3.6 0l5.1 2.9a3.6 3.6 0 0 1 1.8 3.1v5.4a3.6 3.6 0 0 1-1.8 3.1l-5.1 2.9a3.6 3.6 0 0 1-3.6 0l-5.1-2.9a3.6 3.6 0 0 1-1.8-3.1V9.3a3.6 3.6 0 0 1 1.8-3.1z"/><circle cx="12" cy="12" r="3"/></svg>
```

Bila nama ikon tidak ada di versi `lucide-react` terpasang, perbarui paket; jangan ganti ke ikon bermakna lain.

## 9. Implementasi Khusus

### 9.1 Chart "Spending" (area sparkline bertekstur)
Garis magenta bergerigi, area pink bertekstur grid halus, tekstur **tidak melar** saat lebar berubah.

1. **Layer area (div + CSS)** dengan grid sel ±6px + gradient pink 25% → transparan:
   ```css
   .area{position:absolute;inset:0;
     background:
       repeating-linear-gradient(90deg,color-mix(in srgb,var(--pink-500) 12%,transparent) 0 1px,transparent 1px 6px),
       repeating-linear-gradient(0deg,color-mix(in srgb,var(--pink-500) 8%,transparent) 0 1px,transparent 1px 6px),
       linear-gradient(180deg,color-mix(in srgb,var(--pink-500) 25%,transparent),transparent);
     clip-path:url(#area-clip);}
   ```
2. **clipPath SVG ternormalisasi**: `<clipPath id="area-clip" clipPathUnits="objectBoundingBox">`, path dihitung dari data (x,y dibagi lebar/tinggi, tertutup ke dasar).
3. **Layer garis (SVG)**: `viewBox="0 0 1 1" preserveAspectRatio="none"`, satu `<path>`, `stroke: var(--chart-line)`, `stroke-width: 1.75`, `vector-effect: non-scaling-stroke`, `stroke-linejoin: round`, `fill:none`.
4. Tanpa sumbu/titik/tooltip default (tooltip = **[EKSTENSI]**, lazy). Downsample ≤120 titik, path di-`useMemo`. A11y: `role="img"` + `aria-label` ringkas.

**Bentuk kurva mock** (`lib/series.ts`, seed tetap, 120 titik, interpolasi linear antar anchor + noise ±4% tinggi). Anchor `[x%, tinggi 0=dasar..1=atas]`:
`(0,.27) (4,.22) (9,.30) (13,.12) (17,.34) (21,.46) (26,.40) (31,.50) (37,.45) (43,.52) (49,.44) (55,.50) (60,.43) (66,.46) (71,.36) (75,.28) (79,.40) (83,.55) (87,.60) (90,.70) (93,.88) (96,.97) (98,.80) (100,.79)`.
Untuk data nyata: pakai saldo/pengeluaran harian periode terpilih, normalisasi ke min–max; bentuk di atas hanya untuk mock.

### 9.2 TickProgress (bar garis vertikal)
- Tick vertikal tipis `--tick-w` (1.5px), pitch `--tick-pitch` (3px), tinggi sesuai §3.2. Terisi = warna penuh; sisa = warna sama opacity .15.
- Satu elemen DOM. **Jangan pakai `scaleX`** pada elemen bergradient. Pakai pemotongan:
  ```css
  .tick{position:relative;height:32px;border-radius:2px;overflow:hidden}
  .tick::before,.tick>i{content:"";position:absolute;inset:0;
    background:repeating-linear-gradient(90deg,var(--c) 0 var(--tick-w),transparent var(--tick-w) var(--tick-pitch))}
  .tick::before{opacity:.15}
  .tick>i{clip-path:inset(0 calc((1 - var(--p)) * 100%) 0 0);transition:clip-path .4s cubic-bezier(.2,.8,.2,1)}
  @media (prefers-reduced-motion:reduce){.tick>i{transition:none}}
  ```
  `--p` = 0–1, `--c` = warna kategori. A11y: `role="progressbar"`, `aria-valuenow/min/max`, label.

### 9.3 Hero Goals
Lazy-chunk bersama halaman Goals; tidak dimuat di halaman lain. Awan = SVG inline; tanpa blur/backdrop-filter.

## 10. Data, Format, Kebenaran Konten

- Uang: `Intl.NumberFormat(locale, {style:'currency', currency, maximumFractionDigits:0})` untuk tampilan ringkas; locale/mata uang dari setting. `$` di gambar hanya contoh.
- **Total Balance = Income − Expense.** Badge "-3%" = perubahan Total Balance vs periode sebelumnya; Pill "Sep +19%" = bulan terpilih + perubahan vs bulan sebelumnya. Negatif merah, positif hijau **[EKSTENSI]**.
- Persen kategori = bagian dari total Expense periode. **Persen goal = tersimpan / target (dihitung, bukan hardcode).** Subteks goal: `"$1,400 / $5,000"` dari data.
- Teks AI Insights dari aturan lokal atau layanan AI; render awal tidak boleh bergantung pada keduanya (skeleton lalu isi).
- Semua teks lewat i18n (`en` default, siapkan `id`).

### 10.1 Data mock (`src/mocks/`)
```ts
export const user = { name: 'Andrea Scarano', avatar: null };
export const summary = { month:'Sep', monthChange:0.19, income:3200, expense:720, balanceChange:-0.03 }; // balance=2480 (diturunkan)
export const categories = [ // total 100%
  { key:'credit',    label:'Credit',    pct:.32, tone:'purple', icon:'CreditCard' },
  { key:'transport', label:'Transport', pct:.18, tone:'orange', icon:'Truck' },
  { key:'food',      label:'Food',      pct:.24, tone:'mint',   icon:'ConciergeBell' },
  { key:'bills',     label:'Bills',     pct:.14, tone:'blue',   icon:'ReceiptText' },
  { key:'other',     label:'Others',    pct:.12, tone:'pink',   icon:'CircleDollarSign' },
];
export const insight = { headline:'You spent 18% more on food this month.', detail:'You can save $420/month by adjusting 2 categories.' };
export const suggestions = [
  { title:'Cancel unused subscription', save:12, tone:'red',    icon:'CalendarPen' },
  { title:'Try bulk grocery shopping',  save:12, tone:'purple', icon:'ShoppingBag' },
  { title:'Reduce food spending',       save:72, tone:'mint',   icon:'ConciergeBell' },
  { title:'Review recurring bills',     save:30, tone:'blue',   icon:'ReceiptText' },
];
export const goals = [ // 1400/5000=28%, 1600/5000=32%
  { name:'Emergency Fund',  saved:1400, target:5000, tone:'pink' },
  { name:'Travel to Japan', saved:1600, target:5000, tone:'blue' },
];
```

## 11. Interaksi, State, Motion

- Tap target ≥44×44. Hover hanya di `@media (hover:hover)`. Press: `active:scale-[.98]` + opacity .95, 100ms. Fokus: `focus-visible:ring-2 ring-[--primary-500] ring-offset-2`.
- Loading: skeleton (`--bg-muted`, shimmer `transform`-only). Kosong: teks singkat + tombol aksi. Error: pesan inline + "Retry", bukan modal.
- Motion hanya `transform`, `opacity`, `clip-path` TickProgress; 150–250ms (tick 400ms sekali). Hormati `prefers-reduced-motion`. Transisi halaman: fade 150ms.

## 12. Performa & Aksesibilitas

- Target (Android menengah, 4G): LCP <2.5s, CLS <0.1, INP <200ms. Chunk per rute.
- Tanpa `backdrop-filter`, `filter: blur()`, bayangan besar bertumpuk, atau animasi `width/height/top/left`.
- Gambar AVIF/WebP, `width/height`, `loading="lazy"` kecuali LCP. 1 variable font, preload. Reservasi tinggi (skeleton/`aspect-ratio`). Kartu `memo`, `key` stabil.
- Putih di atas `--primary-500` ≈ 2.5:1: pertahankan demi kesesuaian visual; teks pada Button ≥16px/500. Token opsional `--primary-600:#0779A8` bila audit A11y diminta.
- Warna bukan satu-satunya penanda; semua IconButton ber-`aria-label`; `h1` judul halaman, `h2` section; zoom 200% tanpa overflow horizontal. Mode gelap di luar lingkup.

## 13. QA Visual Terukur

1. **Cek tanpa file gambar** (selalu): screenshot 390×844, `deviceScaleFactor:2`, `reducedMotion:'reduce'`, data mock, 3 rute ke `tests/visual/out/`. Verifikasi dimensi §3.2 lewat `getBoundingClientRect` (toleransi ±4px): tinggi kartu balance 240, income/expense 131, baris spending 72, insight card 310, suggestion 84, goal item 134, tombol Add Goal 60.
2. **Bila `docs/reference/*.png` ada**: skala crop ke lebar 390, buang area chrome (status bar ±44px atas, home indicator ±24px bawah) di kedua gambar, bandingkan tinggi yang sama. Hasilkan gambar berdampingan (referensi | hasil | diff) ke `tests/visual/out/side-by-side-*.png` dan **buka untuk diperiksa visual**. Metrik: piksel berbeda ≤20% per layar (penanda saja; keputusan akhir dari pemeriksaan visual per elemen §15).
3. Maksimal 3 iterasi per layar; sisa selisih dilaporkan ke pengguna.

## 14. Urutan Kerja untuk AI Agent

1. Migrasi token (§3, §3.4) dan font; hapus sisa warna teal.
2. Bangun primitif §7, lalu `SpendingAreaChart` (§9.1) + `lib/series.ts`.
3. Re-skin Dashboard → Insights → Goals pada 390px mengikuti §6 dan ritme §3.2.
4. Terapkan bahasa visual yang sama ke halaman lain (Master, Transaction, Closing) tanpa mengubah perilaku.
5. QA §13 per layar; perbaiki.
6. Breakpoint §5, skeleton/empty/error, a11y.
7. Jalankan checklist §15 dan laporkan hasil; minta pengguna membandingkan screenshot dengan gambar referensi.

## 15. Checklist Penerimaan

- [ ] Tidak ada warna teal tersisa; token §3/§3.4 aktif; tidak ada hex di komponen.
- [ ] Tidak ada bingkai ponsel/status bar/home indicator/latar abu presentasi di UI.
- [ ] Pada 390px: urutan, warna, radius, ritme vertikal, hierarki teks sama dengan gambar (±4px; tinggi elemen §3.2).
- [ ] Font Plus Jakarta Sans terpasang; angka uang `tabular-nums`.
- [ ] Ikon sesuai §8 (cloche, truk, kalender-pensil, hexagon custom).
- [ ] TickProgress pakai `clip-path` (bukan `scaleX`), 1 elemen DOM, tick semua baris spending sejajar kiri.
- [ ] Chart: garis 1.75px, tekstur grid seragam di lebar 320–1440px, puncak kanan sejajar baris nilai.
- [ ] Balance = Income − Expense; persen goal dihitung (28% dan 32% dari mock); "Emergency Fund" benar.
- [ ] Goals: hero + container menumpuk −28px; ilustrasi aset orisinal/berlisensi (bukan karakter referensi).
- [ ] `viewport-fit=cover`, `theme-color` per rute, hero naik ke belakang status bar.
- [ ] Tidak ada overflow horizontal di 320–1440px; target sentuh ≥44px; `prefers-reduced-motion` dihormati.
- [ ] Lighthouse mobile: Performance ≥90, A11y ≥95.
