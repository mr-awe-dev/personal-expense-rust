import { NavLink, Outlet, useNavigate } from 'react-router'
import { BarChart3, CalendarDays, PiggyBank, Plus, Receipt, Sparkles } from 'lucide-react'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'

const NAV_ITEMS = [
  { to: '/', label: STRINGS.nav.today, icon: CalendarDays, end: true },
  { to: '/transaksi', label: STRINGS.nav.transactions, icon: Receipt, end: false },
  { to: '/ringkasan', label: STRINGS.nav.summary, icon: BarChart3, end: false },
  { to: '/insights', label: STRINGS.nav.insights, icon: Sparkles, end: false },
  { to: '/goals', label: STRINGS.nav.goals, icon: PiggyBank, end: false },
] as const

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-app">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary-500 focus:px-3 focus:py-2 focus:text-primary-foreground"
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
        'fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-primary-500 text-primary-foreground shadow-card transition duration-100 active:scale-[.98] active:opacity-95',
        'bottom-[calc(var(--nav-height)+1rem+var(--spacing-safe-b))] md:bottom-6',
      )}
    >
      <Plus aria-hidden strokeWidth={1.75} className="size-7" />
    </button>
  )
}

/** §5 bottom tab bar — putih, radius atas 24, ikon outline 24, aktif --primary-500, tinggi 64 + safe-area. */
function BottomNav() {
  return (
    <nav
      aria-label={STRINGS.nav.openMenu}
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 rounded-t-[24px] bg-bg-surface shadow-[0_-8px_24px_rgb(15_23_42/0.06)]"
    >
      <ul className="mx-auto flex max-w-[1120px] items-stretch justify-around px-2">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[var(--nav-height)] flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-normal transition-colors',
                  isActive ? 'text-primary-500' : 'text-text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon aria-hidden strokeWidth={isActive ? 2 : 1.75} className="size-6" />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
