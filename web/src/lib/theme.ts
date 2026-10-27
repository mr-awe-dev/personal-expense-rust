import { useSyncExternalStore } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'pet.theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function storedMode(): ThemeMode {
  const value: unknown = localStorage.getItem(STORAGE_KEY)
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

let mode: ThemeMode = storedMode()

export function isDark(): boolean {
  return mode === 'dark' || (mode === 'system' && media.matches)
}

function applyToDocument(): void {
  document.documentElement.classList.toggle('dark', isDark())
}

/* State tombol tema ditulis imperatif (atribut data) agar tertangkap SINKRON oleh
   snapshot view-transition — className hasil render React baru tiba di frame berikut. */
function markActiveOption(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-theme-option]')) {
    const active = el.dataset.themeOption === mode
    el.dataset.active = String(active)
    el.setAttribute('aria-pressed', String(active))
  }
}

function notify(): void {
  for (const listener of listeners) listener()
}

type TransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

export function setThemeMode(next: ThemeMode, origin?: { x: number; y: number }): void {
  if (next === mode) return
  mode = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    /* storage diblokir — mode hanya hidup di sesi ini */
  }
  const doc = document as TransitionDocument
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || !origin || reduce) {
    applyToDocument()
    markActiveOption()
    notify()
    return
  }
  const root = document.documentElement
  const radius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  )
  root.style.setProperty('--vt-x', `${origin.x}px`)
  root.style.setProperty('--vt-y', `${origin.y}px`)
  root.style.setProperty('--vt-r', `${Math.ceil(radius)}px`)
  root.classList.add('theme-anim')
  const transition = doc.startViewTransition(() => {
    applyToDocument()
    markActiveOption()
  })
  void transition.finished.finally(() => root.classList.remove('theme-anim'))
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

media.addEventListener('change', () => {
  if (mode !== 'system') return
  applyToDocument()
  markActiveOption()
  notify()
})

applyToDocument()

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, () => mode)
}
