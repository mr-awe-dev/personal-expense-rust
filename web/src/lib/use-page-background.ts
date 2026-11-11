import { useEffect } from 'react'

/**
 * Warnai latar dokumen (`<body>`) sementara untuk satu rute.
 *
 * Latar halaman auth memakai `svh` (tinggi viewport terkecil iOS) supaya posisinya tidak
 * bergeser saat toolbar browser muncul/hilang. Saat toolbar disembunyikan area terlihat lebih
 * tinggi daripada dokumen, sehingga tanpa ini muncul pita polos di bawah. Warna `<body>`
 * dipropagasi ke canvas, jadi gradasinya tetap mulus menyambung dengan halaman.
 */
export function usePageBackground(background: string): void {
  useEffect(() => {
    const previous = document.body.style.background
    document.body.style.background = background
    return () => {
      document.body.style.background = previous
    }
  }, [background])
}
