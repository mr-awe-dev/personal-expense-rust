/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
}

declare global {
  interface ImportMeta {
    readonly env: ImportMetaEnv
  }

  interface RequestInit {
    /**
     * Generator fetch-client Orval meneruskan `AbortSignal` secara langsung ke
     * fungsi API (`me(signal)`), sedangkan `RequestInit` DOM seluruh propertinya
     * opsional sehingga memicu pemeriksaan "weak type". Properti ini memberi
     * satu titik temu dengan `AbortSignal` agar tipe itu tetap valid.
     */
    readonly aborted?: boolean
  }
}

export {}