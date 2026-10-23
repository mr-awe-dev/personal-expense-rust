import { NavLink, Outlet, useNavigate } from 'react-router'
import { BarChart3, CalendarDays, Plus, Receipt, Tags, Settings2 } from 'lucide-react'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'

const NAV_ITEMS = [
  { to: '/', label: STRINGS.nav.today, icon: CalendarDays, end: true },
  { to: '/transaksi', label: STRINGS.nav.transactions, icon: Receipt, end: false },
  { to: '/kategori', label: STRINGS.nav.categories, icon: Tags, end: false },
  { to: '/ringkasan', label: STRINGS.nav.summary, icon: BarChart3, end: false },
  { to: '/pengaturan', label: STRINGS.nav.settings, icon: Settings2, end: false },
] as const

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Lewati ke konten
      </a>
      <main id="konten-utama" className="flex-1 pb-[calc(var(--nav-height)+var(--spacing-safe-b))]">
        <Outlet />
      </main>
      <QuickAddButton />
      <BottomNav />
    </div>
  )
}

function QuickAddButton() {
  const navigate = useNavigate()

  return (
    <button
      type="button"
      aria-label={STRINGS.common.addTransaction}
      onClick={() => void navigate('/transaksi?add=1')}
      className={cn(
        'fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95',
        'bottom-[calc(var(--nav-height)+1rem+var(--spacing-safe-b))] md:bottom-6',
      )}
    >
      <Plus aria-hidden className="size-7" />
    </button>
  )
}

function BottomNav() {
  return (
    <nav
      aria-label={STRINGS.nav.openMenu}
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur"
    >
      <ul className="mx-auto flex max-w-3xl items-stretch justify-around px-2">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[var(--nav-height)] flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon aria-hidden className="size-5" />
                  <span>{label}</span>
                  <span
                    aria-hidden
                    className={cn(
                      'h-0.5 w-6 rounded-full transition-colors',
                      isActive ? 'bg-primary' : 'bg-transparent',
                    )}
                  />
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}