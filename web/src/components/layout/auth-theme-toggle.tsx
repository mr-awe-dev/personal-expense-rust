import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { STRINGS } from '~/lib/strings'
import { setThemeMode, useThemeMode, type ThemeMode } from '~/lib/theme'

/**
 * Pengalih tema untuk halaman autentikasi — terang/gelap/sistem dalam pil kecil.
 *
 * Memakai arsitektur tema yang sudah ada (`lib/theme.ts`: preferensi tersimpan di
 * `localStorage` + mode sistem + anti-FOUC lewat `public/theme-init.js`), jadi pilihan tema
 * berlaku ke seluruh aplikasi dan bertahan setelah reload.
 */

const OPTIONS: ReadonlyArray<{ mode: ThemeMode; icon: LucideIcon; label: string }> = [
  { mode: 'light', icon: Sun, label: STRINGS.settings.theme.light },
  { mode: 'dark', icon: Moon, label: STRINGS.settings.theme.dark },
  { mode: 'system', icon: Monitor, label: STRINGS.settings.theme.system },
]

export function AuthThemeToggle() {
  const mode = useThemeMode()

  return (
    <div
      role="group"
      aria-label={STRINGS.settings.theme.title}
      data-qa="auth-theme-toggle"
      className="login-glass flex items-center gap-0.5 rounded-full border p-1"
    >
      {OPTIONS.map(({ mode: option, icon: Icon, label }) => (
        <button
          key={option}
          type="button"
          data-theme-option={option}
          data-active={String(option === mode)}
          aria-pressed={option === mode}
          aria-label={label}
          title={label}
          onClick={(event) => setThemeMode(option, { x: event.clientX, y: event.clientY })}
          className="grid size-9 place-items-center rounded-full text-[var(--login-muted)] outline-none transition-colors duration-150 hover:text-[var(--login-foreground)] focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:bg-[var(--login-accent)] data-[active=true]:text-white"
        >
          <Icon aria-hidden strokeWidth={1.75} className="size-[18px]" />
        </button>
      ))}
    </div>
  )
}
