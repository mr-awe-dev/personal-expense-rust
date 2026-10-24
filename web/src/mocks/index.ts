/** §10.1 Data mock — hanya untuk test/Storybook/fallback visual QA. */

export const mockUser = { name: 'Andrea Scarano', avatar: null as string | null }

export const mockSummary = {
  month: 'Sep',
  monthChange: 0.19,
  income: 3200,
  expense: 720,
  balanceChange: -0.03,
  balance: 2480,
}

export const mockCategories = [
  { key: 'credit', label: 'Credit', pct: 0.32, tone: 'purple', icon: 'CreditCard' },
  { key: 'transport', label: 'Transport', pct: 0.18, tone: 'orange', icon: 'Truck' },
  { key: 'food', label: 'Food', pct: 0.24, tone: 'mint', icon: 'ConciergeBell' },
  { key: 'bills', label: 'Bills', pct: 0.14, tone: 'blue', icon: 'ReceiptText' },
  { key: 'other', label: 'Others', pct: 0.12, tone: 'pink', icon: 'CircleDollarSign' },
] as const

export const mockInsight = {
  headline: 'You spent 18% more on food this month.',
  detail: 'You can save $420/month by adjusting 2 categories.',
}

export const mockSuggestions = [
  { title: 'Cancel unused subscription', save: 12, tone: 'red', icon: 'CalendarPen' },
  { title: 'Try bulk grocery shopping', save: 12, tone: 'purple', icon: 'ShoppingBag' },
  { title: 'Reduce food spending', save: 72, tone: 'mint', icon: 'ConciergeBell' },
  { title: 'Review recurring bills', save: 30, tone: 'blue', icon: 'ReceiptText' },
] as const

export const mockGoals = [
  { name: 'Emergency Fund', saved: 1400, target: 5000, tone: 'pink' },
  { name: 'Travel to Japan', saved: 1600, target: 5000, tone: 'blue' },
] as const
