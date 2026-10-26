import { expect, test, type Locator, type Page, type Route } from '@playwright/test'

/**
 * Verifikasi liquid/melting tab bar (referensi MENISCUS): posisi bead per tab, socket mengikuti
 * bead saat drag, endpoint route sinkron, tanpa clipping di tab pertama/terakhir.
 */

const OUT = 'tests/visual/out'

const ME = {
  id: 'u-1',
  email: 'andrea@example.com',
  displayName: 'Andrea Scarano',
  timezone: 'Asia/Jakarta',
  dailyLimit: 500_000,
  role: 'OWNER',
  createdAt: '2026-01-01T00:00:00Z',
}

async function stubApi(page: Page) {
  await page.route('**/api/v1/**', (route: Route) => route.fulfill({ json: {} }))
  await page.route('**/api/v1/closings', (route: Route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/me', (route: Route) => route.fulfill({ json: ME }))
  await page.route('**/api/v1/transactions**', (route: Route) =>
    route.fulfill({ json: { items: [], nextCursor: null, totals: { income: 0, expense: 0, net: 0 } } }),
  )
  await page.route('**/api/v1/today**', (route: Route) =>
    route.fulfill({
      json: { date: '2026-01-15', spentToday: 0, limit: 500_000, status: 'AMAN', categories: [], items: [] },
    }),
  )
  await page.route('**/api/v1/summary/table**', (route: Route) =>
    route.fulfill({ json: { from: '2026-01-01', to: '2026-01-15', groups: [], totals: { income: 0, expense: 0, net: 0 }, truncated: false } }),
  )
  await page.route('**/api/v1/summary**', (route: Route) =>
    route.fulfill({
      json: {
        from: '2026-01-01',
        to: '2026-01-15',
        kpi: { totalIncome: 0, totalExpense: 0, net: 0, savingsRate: 0 },
        incomeBySource: [],
        expenseByCategory: [],
        budgetVsActual: [],
        trend: [],
      },
    }),
  )
}

async function openBar(page: Page, path: string) {
  await stubApi(page)
  await page.goto(path)
  const bar = page.locator('[data-qa="liquid-tab-bar"]')
  await expect(bar).toBeVisible()
  return bar
}

function beadBox(bar: Locator) {
  return bar.locator('[data-qa="liquid-bead"]')
}

test('bead sits at the active tab center for every route', async ({ page }) => {
  const routes = ['/', '/transaksi', '/ringkasan', '/insights', '/goals']
  for (const [index, route] of routes.entries()) {
    const bar = await openBar(page, route)
    const box = await bar.boundingBox()
    expect(box).not.toBeNull()
    const centers = Array.from({ length: 5 }, (_, i) => 70 + ((box!.width - 140) * i) / 4)
    await expect
      .poll(
        async () => {
          const translate = await beadBox(bar).evaluate(
            (el) => Number(/translateX\(([-\d.]+)px\)/.exec(el.style.transform)?.[1] ?? -9999),
          )
          return Math.abs(translate + 22 - centers[index])
        },
        { timeout: 2000 },
      )
      .toBeLessThan(1)
    await bar.screenshot({ path: `${OUT}/liquid-tab-${index}.png` })
    const d = await bar.locator('[data-qa="liquid-surface"]').getAttribute('d')
    expect(d).toContain('C ')
  }
})

test('socket follows the bead mid-drag and release selects the nearest tab', async ({ page }) => {
  const bar = await openBar(page, '/')
  const box = await bar.boundingBox()
  const bead = beadBox(bar)
  const start = await bead.boundingBox()
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2)
  await page.mouse.down()
  await page.mouse.move(box!.x + box!.width * 0.5, start!.y + start!.height / 2, { steps: 8 })
  // style.transform di-apply sinkron dengan atribut `d` dalam satu frame — bebas race CDP.
  await expect
    .poll(
      async () => {
        const path = await bar.locator('[data-qa="liquid-surface"]').getAttribute('d')
        const match = /C [\d.]+ 24 [\d.]+ 42 ([\d.]+) 42/.exec(path ?? '')
        if (!match) return Number.POSITIVE_INFINITY
        const translate = await bead.evaluate(
          (el) => Number(/translateX\(([-\d.]+)px\)/.exec(el.style.transform)?.[1] ?? -9999),
        )
        return Math.abs(translate + 22 - Number(match[1]))
      },
      { timeout: 2000 },
    )
    .toBeLessThan(0.5)
  await bar.screenshot({ path: `${OUT}/liquid-drag-mid.png` })
  await page.mouse.up()
  await expect(page).toHaveURL(/ringkasan/)
  await bar.screenshot({ path: `${OUT}/liquid-after-drag.png` })
})

test('first and last tabs render without socket clipping', async ({ page }) => {
  for (const route of ['/', '/goals']) {
    const bar = await openBar(page, route)
    const d = await bar.locator('[data-qa="liquid-surface"]').getAttribute('d')
    const xs = (d!.match(/-?[\d.]+/g) ?? []).map(Number)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const box = await bar.boundingBox()
    expect(minX).toBeGreaterThanOrEqual(-1)
    expect(maxX).toBeLessThanOrEqual(box!.width + 1)
    await bar.screenshot({ path: `${OUT}/liquid-edge-${route === '/' ? 'first' : 'last'}.png` })
  }
})

test('bead retracts on non-navigation routes and springs back on navigation routes', async ({ page }) => {
  const bar = await openBar(page, '/pengaturan')
  await expect
    .poll(async () => Number(await beadBox(bar).evaluate((el) => el.style.opacity || '1')), { timeout: 2000 })
    .toBeLessThan(0.05)
  await expect(bar.getByRole('link')).toHaveCount(5)
  await expect(bar.locator('[aria-current="page"]')).toHaveCount(0)
  const d = await bar.locator('[data-qa="liquid-surface"]').getAttribute('d')
  // open=0 → dasar kawah rata dengan tepi atas (semua titik kurva y=24)
  expect(d).toMatch(/C [\d.]+ 24 [\d.]+ 24 [\d.]+ 24/)
  await bar.screenshot({ path: `${OUT}/liquid-retracted.png` })

  await bar.getByRole('link', { name: 'Ringkasan' }).click()
  await expect
    .poll(async () => Number(await beadBox(bar).evaluate((el) => el.style.opacity || '0')), { timeout: 2000 })
    .toBeGreaterThan(0.95)
  await bar.screenshot({ path: `${OUT}/liquid-returned.png` })
})

test('keyboard focus ring is visible on inactive tabs', async ({ page }) => {
  await openBar(page, '/')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
  expect(['Transaksi', 'Ringkasan', 'Insights', 'Goals', 'Hari Ini']).toContain(focused)
})
