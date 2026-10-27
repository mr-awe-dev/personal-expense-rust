import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * §13.1 QA visual terukur — data mock via route stub, screenshot 390×844 dsf2,
 * dimensi §3.2 via getBoundingClientRect (toleransi ±4px).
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

const GOALS = [
  { id: 'g-1', name: 'Emergency Fund', saved: 1_400_000, target: 5_000_000, tone: 'pink' },
  { id: 'g-2', name: 'Travel to Japan', saved: 1_600_000, target: 5_000_000, tone: 'blue' },
]

function jakartaMonthStart(): string {
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  return `${iso.slice(0, 7)}-01`
}

function isoAdd(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function currentSummary(monthStart: string) {
  const trend = Array.from({ length: 24 }, (_, i) => ({
    date: isoAdd(monthStart, i),
    expense: 180_000 + ((i * 37) % 9) * 60_000 + (i % 5) * 25_000,
  }))
  return {
    from: monthStart,
    to: isoAdd(monthStart, 23),
    kpi: { totalIncome: 48_000_000, totalExpense: 10_800_000, net: 37_200_000, savingsRate: 78 },
    incomeBySource: [{ categoryId: 'i-1', categoryName: 'Gaji', amount: 48_000_000, share: 100 }],
    expenseByCategory: [
      { categoryId: 'c-1', categoryName: 'Credit', amount: 3_456_000, share: 32 },
      { categoryId: 'c-2', categoryName: 'Transport', amount: 1_944_000, share: 18 },
      { categoryId: 'c-3', categoryName: 'Food', amount: 2_592_000, share: 24 },
      { categoryId: 'c-4', categoryName: 'Bills', amount: 1_512_000, share: 14 },
      { categoryId: 'c-5', categoryName: 'Others', amount: 1_296_000, share: 12 },
    ],
    budgetVsActual: [
      {
        categoryId: 'c-3',
        categoryName: 'Food',
        period: 'MONTHLY',
        budgetAmount: 2_000_000,
        spent: 2_592_000,
        remaining: -592_000,
      },
      {
        categoryId: 'c-2',
        categoryName: 'Transport',
        period: 'MONTHLY',
        budgetAmount: 2_500_000,
        spent: 1_944_000,
        remaining: 556_000,
      },
    ],
    trend,
  }
}

function prevSummary(monthStart: string) {
  const prevStart = isoAdd(monthStart, -30)
  return {
    from: prevStart,
    to: isoAdd(prevStart, 29),
    kpi: { totalIncome: 45_000_000, totalExpense: 9_000_000, net: 36_000_000, savingsRate: 78 },
    incomeBySource: [{ categoryId: 'i-1', categoryName: 'Gaji', amount: 45_000_000, share: 100 }],
    expenseByCategory: [
      { categoryId: 'c-1', categoryName: 'Credit', amount: 2_800_000, share: 31 },
      { categoryId: 'c-2', categoryName: 'Transport', amount: 1_700_000, share: 19 },
      { categoryId: 'c-3', categoryName: 'Food', amount: 1_800_000, share: 20 },
      { categoryId: 'c-4', categoryName: 'Bills', amount: 1_400_000, share: 16 },
      { categoryId: 'c-5', categoryName: 'Others', amount: 1_300_000, share: 14 },
    ],
    budgetVsActual: [],
    trend: [],
  }
}

async function stubApi(page: Page) {
  const monthStart = jakartaMonthStart()
  await page.addInitScript(
    (goals) => {
      localStorage.setItem('pet.goals.v1', JSON.stringify(goals))
    },
    GOALS,
  )
  await page.route('**/api/v1/me', (route: Route) => route.fulfill({ json: ME }))
  await page.route('**/api/v1/summary**', (route: Route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/summary/table')) {
      const from = url.searchParams.get('from') ?? monthStart
      return route.fulfill({
        json: {
          from,
          to: isoAdd(from, 23),
          groups: [],
          totals: { income: 48_000_000, expense: 10_800_000, net: 37_200_000 },
          truncated: false,
        },
      })
    }
    const from = url.searchParams.get('from')
    return route.fulfill({
      json: from === monthStart ? currentSummary(monthStart) : prevSummary(monthStart),
    })
  })
}

async function box(page: Page, qa: string) {
  const el = page.locator(`[data-qa="${qa}"]`).first()
  await expect(el).toBeVisible()
  const b = await el.boundingBox()
  if (!b) throw new Error(`boundingBox null untuk ${qa}`)
  return b
}

async function boxCss(page: Page, css: string) {
  const el = page.locator(css).first()
  await expect(el).toBeVisible()
  const b = await el.boundingBox()
  if (!b) throw new Error(`boundingBox null untuk ${css}`)
  return b
}

function near(actual: number, expected: number, tol = 4) {
  expect(Math.abs(actual - expected), `${actual} vs ${expected}±${tol}`).toBeLessThanOrEqual(tol)
}

test.describe('QA visual §13', () => {
  test('Dashboard /ringkasan', async ({ page }) => {
    await stubApi(page)
    await page.goto('/ringkasan')
    await page.waitForSelector('[data-qa="balance-card"]')
    await page.waitForSelector('[data-qa="spending-row"]')
    await page.screenshot({ path: `${OUT}/dashboard.png` })
    await page.screenshot({ path: `${OUT}/dashboard-full.png`, fullPage: true })

    const icon = await box(page, 'header-icon')
    near(icon.width, 50)
    near(icon.height, 50)
    const avatar = await box(page, 'header-avatar')
    near(avatar.width, 50)
    near(avatar.height, 50)

    const balance = await box(page, 'balance-card')
    near(balance.height, 240)
    near(balance.x, 16)
    near(balance.width, 358)

    const pill = await box(page, 'period-pill')
    near(pill.height, 30)

    const badge = await box(page, 'balance-badge')
    near(badge.height, 30)

    const metric = await box(page, 'metric-card')
    near(metric.height, 131)
    near(metric.width, 173)

    const row = await box(page, 'spending-row')
    near(row.height, 72)
    const tick = await boxCss(page, '[data-qa="spending-row"] .tick')
    near(tick.height, 30)
  })

  test('AI Insights /insights', async ({ page }) => {
    await stubApi(page)
    await page.goto('/insights')
    await page.waitForSelector('[data-qa="insight-card"]')
    await page.screenshot({ path: `${OUT}/insights.png` })
    await page.screenshot({ path: `${OUT}/insights-full.png`, fullPage: true })

    const icon = await box(page, 'header-icon')
    near(icon.width, 50)
    near(icon.height, 50)

    const card = await box(page, 'insight-card')
    near(card.height, 310)
    near(card.x, 16)
    near(card.width, 358)
    // Revisi UI 2026-10-27: kartu featured melayang di tepi bawah hero biru (y lama 96 → 188).
    near(card.y, 188, 8)

    const button = await box(page, 'view-details')
    near(button.height, 46)

    const suggestion = await box(page, 'suggestion-row')
    near(suggestion.height, 84)
  })

  test('Goals /goals', async ({ page }) => {
    await stubApi(page)
    await page.goto('/goals')
    await page.waitForSelector('[data-qa="goal-item"]')
    await page.screenshot({ path: `${OUT}/goals.png` })
    await page.screenshot({ path: `${OUT}/goals-full.png`, fullPage: true })

    const hero = await box(page, 'goals-hero')
    near(hero.height, 276)

    const container = await box(page, 'goals-container')
    near(container.x, 16)
    near(container.width, 358)
    // container menumpuk hero −28
    near(hero.y + hero.height - container.y, 28)

    const item = await box(page, 'goal-item')
    near(item.height, 134)
    const itemTick = await boxCss(page, '[data-qa="goal-item"] .tick')
    near(itemTick.height, 32)

    const add = await box(page, 'add-goal')
    near(add.height, 60)
    near(add.width, 326)

    // persen goal dihitung: 1.400.000/5.000.000 = 28%
    await expect(page.locator('[data-qa="goal-item"]').first()).toContainText('28%')
    await expect(page.locator('[data-qa="goal-item"]').nth(1)).toContainText('32%')
  })

  test('tidak ada overflow horizontal 320–1440px', async ({ page }) => {
    await stubApi(page)
    for (const width of [320, 390, 640, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      for (const route of ['/ringkasan', '/insights', '/goals']) {
        await page.goto(route)
        await page.waitForTimeout(250)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, `${route} @${width}px`).toBeLessThanOrEqual(0)
      }
    }
  })
})
