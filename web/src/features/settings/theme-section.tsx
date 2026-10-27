import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { STRINGS } from '~/lib/strings'
import { setThemeMode, useThemeMode, type ThemeMode } from '~/lib/theme'

const OPTIONS: ReadonlyArray<{ mode: ThemeMode; icon: LucideIcon; label: string }> = [
  { mode: 'light', icon: Sun, label: STRINGS.settings.theme.light },
  { mode: 'dark', icon: Moon, label: STRINGS.settings.theme.dark },
  { mode: 'system', icon: Monitor, label: STRINGS.settings.theme.system },
]

export default function ThemeSection() {
  const mode = useThemeMode()

  return (
    <Card radius="lg">
      <CardHeader>
        <CardTitle>{STRINGS.settings.theme.title}</CardTitle>
        <CardDescription>{STRINGS.settings.theme.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={STRINGS.settings.theme.title}>
          {OPTIONS.map(({ mode: option, icon: Icon, label }) => (
            <button
              key={option}
              type="button"
              data-theme-option={option}
              data-active={String(option === mode)}
              aria-pressed={option === mode}
              onClick={(event) => setThemeMode(option, { x: event.clientX, y: event.clientY })}
              className="theme-option flex flex-col items-center gap-1.5 rounded-[var(--r-md)] px-3 py-3.5 text-label font-medium outline-none active:scale-[.98] focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon aria-hidden strokeWidth={1.75} className="size-5" />
              {label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
