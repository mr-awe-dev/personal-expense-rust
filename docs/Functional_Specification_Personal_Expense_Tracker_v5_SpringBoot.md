# Personal Expense Tracker — Spesifikasi v5 (Spring Boot + PostgreSQL, Mobile-First)

> **Menggantikan v4/v3/v2 sepenuhnya.** Keputusan terbaru: backend **Spring Boot**, hosting **VPS sendiri**, domain disiapkan nanti, 2FA ditunda.
> Perubahan: data pindah dari IndexedDB lokal ke **PostgreSQL + API + akun**, dipakai dari **HP (utama) dan laptop**. Satu akun / satu role sekarang, **dirancang siap multi-user**.
> Spek client tetap dipakai sebagai patokan.

---

## 1. Tujuan & Prioritas

| Prioritas | Kebutuhan |
|---|---|
| **P0** | **Mencatat setiap pengeluaran dengan sangat cepat dari HP** (≤ 3 ketukan / ≤ 5 detik) |
| **P0** | **Budget pengeluaran harian** — tahu sisa jatah hari ini |
| **P0** | **Mencatat pemasukan + sumbernya** |
| **P0** | Login aman; data tersinkron HP ↔ laptop |
| P1 | Ringkasan harian/mingguan/bulanan, budget vs aktual, income per sumber |
| P1 | Tutup periode + export Excel (turunan spek client) |
| P1 | Tahan koneksi buruk di HP (antrian offline) |
| P2 | Backup/restore, transaksi berulang, grafik tambahan, multi-user |

Prinsip: **cepat input > lengkap fitur**; HP dulu, laptop menyusul lewat layout responsif yang sama.

## 2. Perubahan dari v3

| Topik | v3 | v4 |
|---|---|---|
| Penyimpanan | IndexedDB (Dexie), 1 perangkat | **PostgreSQL** via API; multi-perangkat |
| Akun | Tidak ada | **Login**; 1 user, role `owner`; signup publik dimatikan; skema **siap multi-user** |
| Data fetching | Dexie live query | **TanStack Query** (+ cache persisten) |
| Offline | Native (lokal) | **Optimistic update + antrian offline (outbox)** dengan ID dari klien (idempotent) |
| Closing/export | Export di klien (ExcelJS lazy) | **Export di server**; arsip dapat diunduh ulang kapan saja |
| Backup | JSON di klien | `pg_dump` terjadwal + export JSON dari app |
| Keamanan | Seadanya (lokal) | Argon2id, session cookie httpOnly, rate limit, CSP, validasi Bean Validation di server |
| Deploy | Static hosting | Docker Compose (Caddy + API + Postgres) di VPS, HTTPS wajib (PWA) |
| Backend | – | **Spring Boot (Java)**; kontrak OpenAPI → klien TypeScript dibangkitkan otomatis |

## 3. Arsitektur

```
HP / Laptop (PWA, React)
        │ HTTPS (cookie session + token CSRF)
        ▼
   Caddy ── /            → static web (immutable cache, brotli)
        └── /api/*       → API (Spring Boot, Java, virtual threads)
                               │  Spring Data JPA + JdbcClient
                               ▼
                         PostgreSQL ──► pg_dump harian (terenkripsi) → penyimpanan off-box
```

**Repo (monorepo sederhana)**

```
web/      # Vite + React + TS + Tailwind (PWA), pnpm
api/      # Spring Boot (Maven): Web MVC, Security, Session JDBC, JPA, Flyway
infra/    # docker-compose.yml, Caddyfile, skrip backup/restore
docs/     # spesifikasi, openapi.json (hasil generate)
```

**Kontrak API:** springdoc-openapi (code-first) → `openapi.json` → **Orval** membangkitkan tipe TS, hook TanStack Query, dan skema Zod untuk web. CI meregenerasi dan **gagal bila ada diff** (kontrak tidak boleh drift).

**Logika hitung hanya di server** (sisa harian, difference, persen *largest remainder*, agregasi) → tidak ada duplikasi; klien hanya menampilkan. Satu-satunya logika klien: parsing input `25k` / `1,5jt` dan format `Intl` (di-unit-test).

**API package-by-feature:** `auth, user, category, budget, transaction, summary, closing, export, common`. Tiap fitur: `controller → service → repository`, DTO berupa `record`, validasi Jakarta Bean Validation.

## 4. Akun, Auth, Role

**Sekarang**: 1 akun, 1 role (`owner`). **Dirancang untuk nanti**: tiap tabel data punya `user_id`; role berupa enum yang bisa ditambah (`member`, dst.); semua query **wajib** ter-scope `user_id`.

| Aspek | Keputusan |
|---|---|
| Registrasi | **Dimatikan**. Akun dibuat lewat `ApplicationRunner` profil `cli` (`java -jar api.jar --spring.profiles.active=cli create-user <email>`). |
| Kredensial | Email + password; hash **Argon2id**; panjang minimal 12; ganti password di Pengaturan |
| Sesi | **Cookie session** `HttpOnly; Secure; SameSite=Lax`, disimpan via **Spring Session JDBC** di Postgres (DB tidak boleh terekspos; backup wajib dienkripsi); **sliding expiry 30 hari** (nyaman di HP); daftar & revoke sesi perangkat (P2) |
| Bukan JWT di localStorage | Menghindari pencurian token via XSS |
| Proteksi | Rate limit login (Bucket4j, per IP + per email), delay progresif, **CSRF bawaan Spring Security** (cookie `XSRF-TOKEN` → header `X-XSRF-TOKEN`), header keamanan (CSP, HSTS, `X-Content-Type-Options`) via Spring Security + Caddy |
| Lupa password | Reset via **kirim OTP 8 digit ke email terdaftar** (Brevo, `EMAIL_ENABLED`); CLI `issue-reset-code` tetap sebagai jalur darurat |
| 2FA / Passkey | **Ditunda** (keputusan). Disarankan kelak karena data finansial; Spring Security mendukung passkey/WebAuthn, TOTP bisa ditambah lewat tabel kredensial terpisah |
| Otorisasi | Semua endpoint `authenticated()`; `userId` diambil dari `SecurityContext` (**bukan** dari request); repository selalu menyertakan `user_id`; opsional **Row-Level Security** Postgres sebagai lapis kedua saat multi-user |
| Multi-user ke depan | Tambah role/`member` + registrasi/undangan. Jika kelak ingin **berbagi buku kas** (rumah tangga), tambahkan konsep `ledger` lewat migrasi — tidak dikerjakan sekarang |

Implementasi: **Spring Security** (login JSON, `Argon2PasswordEncoder` — butuh BouncyCastle, authority `ROLE_OWNER`, `@PreAuthorize` siap untuk role tambahan) + **Spring Session JDBC** (sliding 30 hari).

## 5. Fitur

### 5.1 Quick-Add (P0, inti)

| Field | Perilaku |
|---|---|
| Jenis | Toggle **Pengeluaran** (default) / **Pemasukan** |
| Amount | **Autofocus**, keypad numerik (`inputMode="numeric"`), format ribuan otomatis, mendukung `25k` / `1,5jt` |
| Kategori / Sumber | **Chip** diurutkan dari paling sering/terakhir dipakai; **buat kategori baru langsung dari form** |
| Tanggal | Default **hari ini** (zona waktu user); chip "Kemarin"; ketuk untuk memilih |
| Catatan | Opsional, ≤ 200 karakter |

- **FR-QA-01** `Enter`/tombol Simpan: simpan, reset form (kategori terakhir dapat dipertahankan), fokus kembali ke Amount, toast **Undo**.
- **FR-QA-02** **Optimistic**: transaksi muncul seketika; ID (UUIDv7) dibuat di klien dan dikirim lewat `PUT /transactions/:id` (**idempotent** — retry tidak membuat duplikat). Server memakai `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid`; ID milik user lain ditolak (404), tidak pernah menimpa.
- **FR-QA-03** Gagal jaringan → masuk **antrian offline**, badge "belum tersinkron", dikirim ulang otomatis saat online (urut sesuai waktu). **Cakupan offline:** tambah/ubah/hapus transaksi dan tambah kategori inline (semua ber-ID klien); halaman baca menampilkan cache terakhir dengan label "data per <waktu>". Master, budget, dan closing butuh online.
- **FR-QA-04** Pengeluaran tanpa kategori diperbolehkan ("Tanpa kategori"); pemasukan **wajib** punya sumber.
- **FR-QA-05** Amount integer 1 … 999.999.999.999.
- **FR-QA-06** Tombol **+** mengambang (FAB) di semua halaman; layout aman untuk *safe-area* HP, target sentuh ≥ 44 px.

### 5.2 Hari Ini (halaman utama)

- Kartu **Sisa Hari Ini** = `batas harian − pengeluaran hari ini`; progress + status (Aman < 80% / Waspada 80–100% / Melebihi > 100%), dengan teks/ikon (bukan warna saja).
- Belum ada batas harian → tampil total hari ini + ajakan mengatur budget.
- Ringkas per kategori ber-budget harian (terpakai / limit).
- Daftar transaksi hari ini (edit/hapus inline + Undo).
- (P2) rata-rata harian bulan ini & proyeksi.

### 5.3 Kategori & Sumber Pemasukan

- Dua daftar: **Pengeluaran** dan **Sumber Pemasukan** (field `name`, 1–50, unik per jenis, case-insensitive).
- CRUD; hapus ditolak (409) bila dipakai → tawarkan **Arsipkan** (hilang dari chip, histori utuh). Rename aman.

### 5.4 Budgeting

- **Batas total harian** (opsional) di profil user.
- **Budget per kategori pengeluaran**: `amount`, `period` (`daily` | `monthly`), `description`. 1 kategori = 1 budget.
- Income tidak perlu budget. Tidak ada rollover.
- **Difference** (positif = baik): `Budget − Actual`. Harian dibandingkan dengan hari ini, bulanan dengan bulan berjalan.
- Budget **opsional**; transaksi tidak pernah diblokir karena budget.

### 5.5 Transaksi

- Kolom: Tanggal, Jenis, Kategori/Sumber, Catatan, Amount.
- Edit: ketuk baris → form terisi (Update/Cancel). Delete + Undo (Undo = `PUT` ulang dengan ID yang sama).
- Sort: tanggal (naik/turun; default terbaru), Amount, Kategori.
- Filter: rentang tanggal, jenis, kategori; search catatan (debounce 250 ms).
- **Pagination keyset** (cursor `date, created_at, id`), infinite scroll di HP; virtualisasi bila > 200 baris termuat.
- Footer: total Income, Expense, Net sesuai filter (dihitung server).
- Konflik edit antar perangkat: *last-write-wins* (cukup untuk 1 user).

### 5.6 Summary & Dashboard

Periode: Hari ini / Minggu ini / Bulan ini / Kustom (default Bulan ini). **Semua agregasi dihitung di SQL** (`GROUP BY`), klien hanya menerima angka ringkas.

- KPI: Total Income, Total Expense, **Net**, Savings Rate.
- **Income per sumber** (donut + %).
- **Expense per kategori** (donut + %).
- **Budget vs Actual** per kategori (bar).
- **Tren pengeluaran harian** dengan garis batas harian.
- Tabel Summary sesuai spek client: `Date, Type, Category, Description, Amount, Budget Amount, Difference`, dikelompokkan per kategori (subtotal membawa Budget & Difference; Grand Total + Net).
- Persentase dijaga total = 100% (largest remainder); pembagian nol ditangani; grafik punya alternatif teks (a11y).

### 5.7 Tutup Periode (Closing) & Export

1. Periode default = tanggal transaksi **pertama & terakhir yang belum ditutup**; dapat diubah.
2. **Preview** (`GET /closings/preview`): jumlah transaksi, Income, Expense, Net.
3. **Tutup**: `POST /closings` dalam **satu transaksi DB** — buat `closings` log + set `closing_id` pada transaksi dalam rentang. Transaksi hilang dari tampilan berjalan (sesuai maksud client); **kategori, sumber, dan budget tidak berubah**.
4. **Export Excel** dari server (`GET /closings/:id/export.xlsx`, streaming) — **dapat diunduh ulang kapan saja** dari riwayat, karena data tidak dihapus.
   - Nama: `closing_YYYYMMDD-YYYYMMDD.xlsx`.
   - **Di atas tabel**: Periode, Total Income, Total Expense, **Selisih (Income − Expense)**.
   - Tabel 7 kolom sama dengan Summary; angka bertipe number `#,##0`, tanggal bertipe date, freeze pane, autofilter; teks bebas ditulis sebagai string (anti formula-injection).
5. **Buka kembali** periode (`POST /closings/:id/reopen`) kapan saja.
6. **Hapus permanen** data arsip: aksi terpisah, konfirmasi ketik `HAPUS`.

### 5.8 Pengaturan & Backup

- Profil: zona waktu (default `Asia/Jakarta`), batas harian, ganti password.
- Export JSON seluruh data (`schemaVersion`); import (P2, validasi di server, replace atomic).
- Server: **`pg_dump` harian** → penyimpanan off-box **terenkripsi**, retensi 14 hari, **uji restore** berkala.

## 6. Data Model (PostgreSQL)

Aturan: PK `uuid` (UUIDv7, boleh dibuat klien); uang `bigint` (IDR utuh, tanpa float); tanggal bisnis `date`; timestamp `timestamptz`; semua tabel data punya `user_id`.

```sql
create extension if not exists citext;

create type tx_type       as enum ('income', 'expense');
create type budget_period as enum ('daily', 'monthly');
create type user_role     as enum ('owner');            -- tambah nilai saat multi-role

create table users (
  id            uuid primary key,
  email         citext not null unique,
  password_hash text   not null,
  role          user_role not null default 'owner',
  display_name  text,
  timezone      text   not null default 'Asia/Jakarta',
  daily_limit   bigint check (daily_limit >= 0),
  disabled_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Tabel sesi (SPRING_SESSION, SPRING_SESSION_ATTRIBUTES) dibuat oleh migrasi Flyway dari skema bawaan Spring Session JDBC.

create table categories (                      -- expense: kategori; income: sumber pemasukan
  id         uuid primary key,
  user_id    uuid not null references users(id) on delete cascade,
  type       tx_type not null,
  name       text not null check (char_length(name) between 1 and 50),
  name_key   text not null,                    -- lower(trim(name))
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, type, name_key),
  unique (id, type)                            -- untuk FK komposit di transactions
);

create table budgets (                         -- hanya kategori bertipe expense (dicek di service)
  id          uuid primary key,
  user_id     uuid not null references users(id) on delete cascade,
  category_id uuid not null references categories(id),
  period      budget_period not null,
  amount      bigint not null check (amount >= 0),
  description text not null default '' check (char_length(description) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, category_id)
);

create table closings (
  id            uuid primary key,
  user_id       uuid not null references users(id) on delete cascade,
  period_start  date not null,
  period_end    date not null,
  total_income  bigint not null,
  total_expense bigint not null,
  net           bigint not null,
  tx_count      integer not null,
  file_name     text not null,
  closed_at     timestamptz not null default now(),
  check (period_start <= period_end)
);

create table transactions (
  id          uuid primary key,                -- dibuat klien → idempotent
  user_id     uuid not null references users(id) on delete cascade,
  date        date not null,
  type        tx_type not null,
  category_id uuid,
  description text not null default '' check (char_length(description) <= 200),
  amount      bigint not null check (amount > 0 and amount <= 999999999999),
  closing_id  uuid references closings(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (category_id, type) references categories (id, type),   -- tipe harus cocok
  check (type = 'expense' or category_id is not null)                 -- income wajib punya sumber
);

-- indeks utama: hanya transaksi berjalan (belum ditutup)
create index tx_user_date   on transactions (user_id, date desc, created_at desc, id) where closing_id is null;
create index tx_user_type   on transactions (user_id, type, date)                     where closing_id is null;
create index tx_user_cat    on transactions (user_id, category_id, date)              where closing_id is null;
create index tx_user_closing on transactions (user_id, closing_id);
```

Migrasi: **Flyway** (SQL ter-versi di `api/src/main/resources/db/migration`), `spring.jpa.hibernate.ddl-auto=validate`. Pool HikariCP kecil (maks ~10). Pemetaan: `bigint`→`long`, `date`→`LocalDate`, enum PG → `@JdbcTypeCode(SqlTypes.NAMED_ENUM)`. **Upsert transaksi** memakai native `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid` — hindari `save()` dengan ID buatan klien (select-before-insert + risiko menimpa baris user lain).

## 7. API (`/api/v1`, JSON, Bean Validation di setiap request, kontrak OpenAPI via springdoc)

| Area | Endpoint |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /me`, `PATCH /me` (timezone, dailyLimit), `POST /auth/change-password` |
| Kategori | `GET /categories?type&includeArchived`, `POST`, `PATCH /:id`, `DELETE /:id` (409 bila dipakai) |
| Budget | `GET /budgets`, `PUT /budgets/:categoryId`, `DELETE /budgets/:categoryId` |
| Transaksi | `GET /transactions?from&to&type&categoryId&q&sort&cursor&limit`, `PUT /transactions/:id` (upsert idempotent), `PATCH /:id`, `DELETE /:id` |
| Hari Ini | `GET /today?date=` → total, sisa, status, rincian per kategori ber-budget harian |
| Summary | `GET /summary?from&to` (KPI + per kategori + per sumber + tren), `GET /summary/table?from&to` |
| Closing | `GET /closings`, `GET /closings/preview?from&to`, `POST /closings`, `GET /closings/:id/export.xlsx`, `POST /closings/:id/reopen`, `DELETE /closings/:id/data` |
| Data | `GET /export/backup.json`, `POST /import` (P2) |
| Ops | `GET /health` |

Format error seragam `{ code, message, fieldErrors? }`; status 400/401/403/404/409/422/429.

## 8. Requirement Non-Fungsional

| Area | Requirement |
|---|---|
| **Mobile-first** | Desain mulai 360 px; bottom-nav + FAB; tabel menjadi kartu di HP; *safe-area insets*; PWA dapat di-install |
| Performa klien | LCP < 2 s (4G), INP < 200 ms, CLS < 0.1; initial JS ≤ ~150 kB gzip; route `lazy()`; chart lazy |
| Performa API | p95 < 150 ms untuk CRUD, < 300 ms untuk summary pada ≥ 100.000 transaksi; agregasi SQL + indeks parsial; kompresi brotli/gzip; keyset pagination |
| Ketahanan | Optimistic update + rollback bila ditolak; outbox offline; error boundary per route; empty/loading/error state di tiap halaman |
| Keamanan | Lihat §4; HTTPS + HSTS; secret via env (bukan di repo); query terparameter (JPA/JdbcClient); CSP ketat; tanpa `dangerouslySetInnerHTML`; log tanpa data sensitif |
| Aksesibilitas | WCAG 2.2 AA: label, keyboard, fokus terlihat, `aria-live` untuk toast/error, kontras |
| Lokalisasi | UI Indonesia; `Intl` `id-ID` untuk Rupiah & tanggal; teks di satu file konstanta |
| Observabilitas | Spring Boot Actuator (hanya `/actuator/health` yang publik), log JSON terstruktur, error tracking opsional (Sentry/GlitchTip) |
| Kualitas | TypeScript `strict` (web); logika domain di service API ≥ 90% tercakup test |

## 9. Tech Stack

| Area | Pilihan |
|---|---|
| Frontend | **Vite + React + TypeScript (strict)**, **Tailwind CSS v4**, shadcn/ui (Radix), `lucide-react`, React Router (`lazy()`), React Compiler |
| Data klien | **TanStack Query** + `persistQueryClient` (IndexedDB) + outbox offline (idb-keyval); form: React Hook Form + Zod (dibangkitkan Orval); tabel: TanStack Table; chart: Recharts (lazy) |
| Kontrak API | springdoc-openapi → **Orval** (tipe TS + hook + Zod) |
| PWA | `vite-plugin-pwa` (precache app shell, manifest, ikon, `display: standalone`) |
| Backend | **Java LTS (21+) + Spring Boot** (versi stabil terbaru), Web MVC dengan **virtual threads** (`spring.threads.virtual.enabled=true`), **Maven** |
| Database | **PostgreSQL**; Spring Data JPA (CRUD) + `JdbcClient`/native SQL (agregasi summary); **Flyway**; HikariCP |
| Auth | **Spring Security** + **Spring Session JDBC** + Argon2id; Bucket4j (rate limit) |
| Excel | **Apache POI SXSSF** (streaming, memori rendah) |
| Deploy | **Docker Compose**: Caddy (TLS otomatis, static + reverse proxy) + API (layered jar / Buildpacks, JRE slim, `-XX:MaxRAMPercentage=60`) + Postgres. VPS disarankan **≥ 2 GB RAM** |
| Domain | **Belum ada** → sementara pakai hostname `sslip.io` (mis. `1-2-3-4.sslip.io`; Caddy tetap mendapat sertifikat Let's Encrypt), ganti ke domain sendiri nanti (ubah Caddyfile + origin cookie). Dev lokal memakai `localhost` (dianggap secure context) |
| Backup | `pg_dump` cron → **dienkripsi** (age/gpg) → off-box (S3-compatible/rclone), retensi 14 hari, uji restore berkala |
| Kualitas | web: ESLint + typescript-eslint + jsx-a11y, Prettier (+ tailwind plugin); api: Spotless (format) |
| Test | web: Vitest; api: **JUnit 5 + Spring Boot Test + Testcontainers (Postgres nyata)**; e2e: Playwright (login → quick-add → summary → closing) |
| CI | web: typecheck → lint → test → build (+ cek ukuran bundle); api: `mvn verify`; regenerasi klien OpenAPI (gagal bila diff); build image |

## 10. Aturan Bisnis

1. Uang = integer rupiah (`bigint`); tanggal = `date`/string `YYYY-MM-DD`; tidak ada float.
2. Net = Income − Expense; Difference: positif = baik.
3. Budget opsional; transaksi tidak pernah diblokir karena budget.
4. Pemasukan wajib punya sumber; tipe transaksi harus cocok dengan tipe kategori (FK komposit).
5. Tampilan berjalan hanya memuat `closing_id is null`.
6. Closing, reopen, hapus permanen, restore: **satu transaksi DB**.
7. Kategori yang dipakai tidak dihapus — diarsipkan.
8. Semua data milik `user_id`; tidak ada query tanpa scope user.
9. "Hari ini" mengikuti zona waktu profil user, bukan server.

## 11. Milestone

| M | Isi | Hasil |
|---|---|---|
| M0 | Repo (`web`/`api`/`infra`), Docker Compose, Flyway, **Spring Security + sesi + CSRF + CLI buat user**, generate klien OpenAPI, layout/nav, PWA shell, deploy ke VPS (HTTPS via `sslip.io` sementara) | Bisa login dari HP |
| M1 | Kategori/Sumber + **Quick-Add** + daftar transaksi (edit/hapus/Undo, upsert idempotent) | **Sudah dipakai harian** |
| M2 | Budgeting + halaman **Hari Ini** | Sisa budget harian |
| M3 | Summary & dashboard (agregasi SQL) | Ringkasan |
| M4 | Closing + export Excel (POI) + reopen | Fitur client terpenuhi |
| M5 | Outbox offline (transaksi + kategori inline), backup terenkripsi + uji restore, hardening (rate limit, CSP) | Siap jangka panjang |

## 12. Keputusan (hasil Open Questions)

| # | Topik | Keputusan |
|---|---|---|
| O1 | Backend | **Spring Boot** |
| O2 | Hosting | **VPS sendiri** (Docker Compose + Caddy) |
| O3 | Domain | **Belum ada, disiapkan nanti** — sementara `sslip.io` |
| O4 | 2FA/passkey | **Ditunda** |
| O5 | Offline | **Antrian input (transaksi + kategori inline) + cache baca terakhir**; master/budget/closing butuh online |
| O6 | Closing | Arsip (data tetap ada) + hapus permanen opsional |
| O7 | Multi-user kelak | Akun terpisah dulu; berbagi buku kas (`ledger`) = fase lanjut |

**Masih terbuka:** nama domain dan provider VPS (diputuskan sebelum deploy produksi di M0).
