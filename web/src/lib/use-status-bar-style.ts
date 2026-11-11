import { useEffect } from 'react'

/**
 * Atur `apple-mobile-web-app-status-bar-style` sementara untuk satu rute.
 *
 * iOS membaca meta ini saat aplikasi (PWA) dibuat, jadi nilainya hanya berlaku untuk
 * status bar; halaman sendiri sudah full-bleed lewat `viewport-fit=cover`.
 * Nilai sebelumnya dipulihkan saat komponen dilepas (unmount) — dipakai halaman auth yang
 * ingin status bar tembus penuh, sementara halaman lain memakai setelan global tema.
 */
export function useStatusBarStyle(style: string): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-status-bar-style"]',
    )
    if (!meta) return
    const previous = meta.getAttribute('content')
    meta.setAttribute('content', style)
    return () => {
      if (previous !== null) meta.setAttribute('content', previous)
    }
  }, [style])
}
