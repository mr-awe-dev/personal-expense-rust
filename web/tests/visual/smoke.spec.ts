import { expect, test, type Page, type Route } from '@playwright/test'

/** Smoke visual halaman lain (§14.4) — screenshot 390×844 dengan stub API. */

const ME = {
  id: 'u-1',
  email: 'andrea@example.com',
  displayName: 'Andrea Scarano',
  timezone: 'Asia/Jakarta',
  dailyLimit: 500_000,
  role: 'OWNER',
  createdAt: '2026-01-01T00:00:00Z',
}

const CATEGORIES = [
  { id: 'c-1', type: 'EXPENSE', name: 'Food', archived: false, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'c-2', type: 'EXPENSE', name: 'Transport', archived: false, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'c-3', type: 'EXPENSE', name: 'Credit', archived: false, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'c-4', type: 'EXPENSE', name: 'Lama', archived: true, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'i-1', type: 'INCOME', name: 'Gaji', archived: false, createdAt: '2026-01-01T00:00:00Z' },
]

const BUDGETS = [
  {
    categoryId: 'c-1',
    categoryName: 'Food',
    period: 'DAILY',
    amount: 150_000,
    description: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
]

const TODAY = {
  date: '2026-10-24',
  dailyLimit: 500_000,
  spentToday: 320_000,
  remaining: 180_000,
  status: 'AMAN',
  categories: [
    {
      categoryId: 'c-1',
      categoryName: 'Food',
      limitAmount: 150_000,
      spent: 120_000,
      remaining: 30_000,
    },
  ],
}

const TRANSACTIONS = [
  {
    id: 't-1',
    date: '2026-10-24',
    type: 'EXPENSE',
    categoryId: 'c-1',
    categoryName: 'Food',
    description: 'Makan siang',
    amount: 45_000,
    createdAt: '2026-10-24T03:00:00Z',
    updatedAt: '2026-10-24T03:00:00Z',
  },
  {
    id: 't-2',
    date: '2026-10-23',
    type: 'INCOME',
    categoryId: 'i-1',
    categoryName: 'Gaji',
    description: '',
    amount: 8_000_000,
    createdAt: '2026-10-23T01:00:00Z',
    updatedAt: '2026-10-23T01:00:00Z',
  },
]

const CLOSINGS = [
  {
    id: 'cl-1',
    periodStart: '2026-09-01',
    periodEnd: '2026-09-30',
    totalIncome: 45_000_000,
    totalExpense: 9_000_000,
    net: 36_000_000,
    txCount: 84,
    fileName: 'closing_20260901-20260930.xlsx',
    closedAt: '2026-10-01T00:00:00Z',
  },
]

async function stub(page: Page) {
  await page.route('**/api/v1/me', (r: Route) => r.fulfill({ json: ME }))
  await page.route('**/api/v1/today**', (r: Route) => r.fulfill({ json: TODAY }))
  await page.route('**/api/v1/categories**', (r: Route) => r.fulfill({ json: CATEGORIES }))
  await page.route('**/api/v1/budgets**', (r: Route) => r.fulfill({ json: BUDGETS }))
  await page.route('**/api/v1/transactions**', (r: Route) =>
    r.fulfill({
      json: { items: TRANSACTIONS, nextCursor: null, totals: { income: 8_000_000, expense: 45_000, net: 7_955_000 } },
    }),
  )
  await page.route('**/api/v1/closings/preview**', (r: Route) =>
    r.fulfill({
      json: { from: '2026-10-01', to: '2026-10-24', txCount: 12, totalIncome: 8_000_000, totalExpense: 3_200_000, net: 4_800_000 },
    }),
  )
  await page.route('**/api/v1/closings', (r: Route) => r.fulfill({ json: CLOSINGS }))
}

test('smoke halaman lain', async ({ page }) => {
  await stub(page)
  const OUT = 'tests/visual/out'
  const shots: [string, string][] = [
    ['/', 'today'],
    ['/transaksi', 'transactions'],
    ['/kategori', 'categories'],
    ['/pengaturan', 'settings'],
    ['/404', 'notfound'],
  ]
  for (const [path, name] of shots) {
    await page.goto(path)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${OUT}/smoke-${name}.png` })
  }
})

test('smoke login (sesi 401)', async ({ page }) => {
  await page.route('**/api/v1/me', (r: Route) =>
    r.fulfill({ status: 401, json: { code: 'UNAUTHORIZED', message: 'Tidak terautentikasi.' } }),
  )
  await page.goto('/masuk')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'tests/visual/out/smoke-login.png' })
})

test('konten desktop seragam — semua halaman max 1120px terpusat', async ({ page }) => {
  await stub(page)
  await page.route('**/api/v1/summary**', (r: Route) =>
    r.fulfill({
      json: {
        from: '2026-10-01',
        to: '2026-10-24',
        kpi: { totalIncome: 1, totalExpense: 1, net: 0, savingsRate: 0 },
        incomeBySource: [],
        expenseByCategory: [],
        budgetVsActual: [],
        trend: [],
      },
    }),
  )
  await page.setViewportSize({ width: 1280, height: 900 })
  for (const route of ['/', '/transaksi', '/kategori', '/ringkasan', '/insights', '/goals', '/pengaturan']) {
    await page.goto(route)
    await page.waitForTimeout(250)
    const el = page.locator('[data-qa="page-container"]').first()
    await expect(el).toBeVisible()
    const b = await el.boundingBox()
    if (!b) throw new Error(`container tidak terukur di ${route}`)
    expect(b.width, `${route} width`).toBeGreaterThanOrEqual(1116)
    expect(b.width, `${route} width`).toBeLessThanOrEqual(1124)
    expect(Math.abs(b.x - 80), `${route} centered`).toBeLessThanOrEqual(4)
  }
})

test('wheel picker rentang tanggal di Transaksi', async ({ page }) => {
  await stub(page)
  await page.goto('/transaksi')
  await page.locator('[data-qa="range-trigger"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('listbox')).toHaveCount(3)
  await page.screenshot({ path: 'tests/visual/out/smoke-transaksi-sheet.png' })
  await page.locator('[data-qa="preset-last7"]').click()
  await page.locator('[data-qa="range-apply"]').click()
  const trigger = page.locator('[data-qa="range-trigger"]')
  await expect(trigger).toContainText('–')
  await expect(trigger).not.toContainText('…')
  await page.screenshot({ path: 'tests/visual/out/smoke-transaksi-range.png' })

  await page.locator('[data-qa="sort-trigger"]').click()
  await expect(page.getByRole('dialog', { name: 'Urutkan' })).toBeVisible()
  await page.getByRole('button', { name: 'Amount terbesar' }).click()
  await expect(page.locator('[data-qa="sort-trigger"]')).toContainText('Amount terbesar')
})

test('Hari Ini responsif — tanpa overflow 320–1440 + tampilan desktop', async ({ page }) => {
  await stub(page)
  for (const width of [320, 390, 640, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await page.waitForTimeout(250)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, `@${width}px`).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'tests/visual/out/smoke-today-desktop.png' })
})
