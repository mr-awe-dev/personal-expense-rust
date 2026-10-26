import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * QA bagian Pengaturan (mobile 390px): Tutup periode memakai wheel-picker seperti Transaksi
 * (bukan input tanggal native yang berantakan) dan tombol Sinkronisasi Offline sejajar rapi.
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

const PREVIEW = {
  from: '2026-10-01',
  to: '2026-10-26',
  txCount: 12,
  totalIncome: 5_000_000,
  totalExpense: 1_250_000,
  net: 3_750_000,
}

async function stub(page: Page) {
  await page.route('**/api/v1/**', (route: Route) => route.fulfill({ json: {} }))
  await page.route('**/api/v1/me', (route: Route) => route.fulfill({ json: ME }))
  await page.route('**/api/v1/closings/preview**', (route: Route) => route.fulfill({ json: PREVIEW }))
  await page.route('**/api/v1/closings', (route: Route) => route.fulfill({ json: [] }))
}

test('tutup periode — trigger pill + wheel picker seperti transaksi', async ({ page }) => {
  await stub(page)
  await page.goto('/pengaturan')
  const trigger = page.locator('[data-qa="closing-range-trigger"]')
  await expect(trigger).toBeVisible()
  await expect(trigger).toContainText('1 Okt 2026')
  await expect(trigger).toContainText('26 Okt 2026')

  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('listbox')).toHaveCount(3)
  await page.screenshot({ path: `${OUT}/settings-range-sheet.png` })
  await page.locator('[data-qa="preset-last7"]').click()
  await page.locator('[data-qa="range-apply"]').click()
  await expect(trigger).toContainText('–')

  await page.screenshot({ path: `${OUT}/settings-closing.png`, fullPage: true })
})

test('sinkronisasi offline — dua tombol sejajar dalam satu baris', async ({ page }) => {
  await stub(page)
  await page.goto('/pengaturan')
  const sync = page.locator('[data-qa="outbox-sync"]')
  const clear = page.locator('[data-qa="outbox-clear"]')
  await expect(sync).toBeVisible()
  await expect(clear).toBeVisible()
  const a = await sync.boundingBox()
  const b = await clear.boundingBox()
  expect(a).not.toBeNull()
  expect(b).not.toBeNull()
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(2)
  expect(b!.x).toBeGreaterThan(a!.x + a!.width - 2)
  await page.screenshot({ path: `${OUT}/settings-outbox.png`, fullPage: true })
})
