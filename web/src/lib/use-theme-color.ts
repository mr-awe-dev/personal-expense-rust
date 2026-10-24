import { useEffect } from 'react'

/** §3.3 theme-color per rute — satu efek ringan, tanpa dependensi. */
export function useThemeColor(color: string): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    const previous = meta.getAttribute('content')
    meta.setAttribute('content', color)
    return () => {
      if (previous !== null) meta.setAttribute('content', previous)
    }
  }, [color])
}
