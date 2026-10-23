export const APP_NAME = 'Expense'

export const STRINGS = {
  app: {
    name: 'Personal Expense Tracker',
    tagline: 'Catat pengeluaran, cek sisa budget hari ini.',
  },
  nav: {
    today: 'Hari Ini',
    transactions: 'Transaksi',
    summary: 'Ringkasan',
    settings: 'Pengaturan',
    openMenu: 'Buka menu navigasi',
  },
  auth: {
    loginTitle: 'Masuk',
    loginSubtitle: 'Gunakan email dan password akunmu.',
    email: 'Email',
    password: 'Password',
    submit: 'Masuk',
    submitting: 'Sedang masuk…',
    logout: 'Keluar',
    sessionExpired: 'Sesi berakhir. Silakan masuk lagi.',
    passwordHint: 'Minimal 12 karakter.',
  },
  common: {
    save: 'Simpan',
    cancel: 'Batal',
    close: 'Tutup',
    retry: 'Coba lagi',
    loading: 'Memuat…',
    addTransaction: 'Tambah transaksi',
    rupiah: 'Rupiah',
    today: 'Hari ini',
    yesterday: 'Kemarin',
  },
  errors: {
    network: 'Tidak ada koneksi ke server.',
    unauthorized: 'Tidak terautentikasi.',
    forbidden: 'Akses ditolak.',
    notFound: 'Data tidak ditemukan.',
    conflict: 'Data sudah ada.',
    rateLimited: 'Terlalu banyak permintaan. Coba lagi sebentar.',
    unknown: 'Terjadi kesalahan. Coba lagi.',
    validation: 'Periksa kembali isian yang ditandai.',
  },
  today: {
    title: 'Hari Ini',
    placeholder: 'Ringkasan hari ini, budget, dan transaksi terbaru akan muncul di sini pada M2.',
  },
  transactions: {
    title: 'Transaksi',
    placeholder: 'Daftar transaksi dengan quick-add, edit, dan undo akan tampil di sini pada M1.',
  },
  summary: {
    title: 'Ringkasan',
    placeholder: 'KPI, grafik, dan tabel ringkasan akan tampil di sini pada M3.',
  },
  settings: {
    title: 'Pengaturan',
    profilePlaceholder: 'Zona waktu, batas harian, dan ganti password (M5).',
    closingPlaceholder: 'Tutup periode dan export Excel (M4).',
    offlinePlaceholder: 'Antrean offline dan status sinkronisasi (M5).',
  },
  quickAdd: {
    comingSoon: 'Form quick-add hadir di M1.',
  },
} as const

export type Strings = typeof STRINGS