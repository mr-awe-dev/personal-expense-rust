import { Outlet, useLocation, useNavigate } from 'react-router'
import { BarChart3, CalendarDays, PiggyBank, Plus, Receipt, Sparkles } from 'lucide-react'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { LiquidTabBar, type LiquidTabItem } from '~/components/layout/liquid-tab-bar'

const NAV_ITEMS: readonly LiquidTabItem[] = [
  { to: '/', label: STRINGS.nav.today, icon: CalendarDays, end: true },
  { to: '/transaksi', label: STRINGS.nav.transactions, icon: Receipt, end: false },
  { to: '/ringkasan', label: STRINGS.nav.summary, icon: BarChart3, end: false },
  { to: '/insights', label: STRINGS.nav.insights, icon: Sparkles, end: false },
  { to: '/goals', label: STRINGS.nav.goals, icon: PiggyBank, end: false },
]

/** Ketinggian total bar liquid (protrusion 24 + bar 56 + offset 4) + safe-area. */
const NAV_CLEARANCE = 'calc(5.5rem + var(--spacing-safe-b))'

export function AppShell() {
  const location = useLocation()
  return (
    <div className="flex min-h-dvh flex-col bg-bg-app">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary-500 focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Lewati ke konten
      </a>
      <main id="konten-utama" className="flex-1" style={{ paddingBottom: NAV_CLEARANCE }}>
        <div key={location.pathname} className="page-fade">
          <Outlet />
        </div>
      </main>
      <QuickAddButton />
      <LiquidTabBar items={NAV_ITEMS} />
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
        'bottom-[calc(6rem+var(--spacing-safe-b))] md:bottom-6',
      )}
    >
      <Plus aria-hidden strokeWidth={1.75} className="size-7" />
    </button>
  )
}
