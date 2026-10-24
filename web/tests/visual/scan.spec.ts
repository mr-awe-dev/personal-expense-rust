import { expect, test, type Page, type Route } from '@playwright/test'

/** Alur Scan Struk (§ baru) — OCR di-stub, tanpa tesseract nyata. */

const ME = {
  id: 'u-1',
  email: 'andrea@example.com',
  displayName: 'Andrea Scarano',
  timezone: 'Asia/Jakarta',
  dailyLimit: 500_000,
  role: 'OWNER',
  createdAt: '2026-01-01T00:00:00Z',
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function savedTransaction(amount: number, description: string) {
  return {
    id: 't-scan-1',
    date: '2026-10-24',
    type: 'EXPENSE',
    categoryId: null,
    categoryName: null,
    description,
    amount,
    createdAt: '2026-10-24T08:00:00Z',
    updatedAt: '2026-10-24T08:00:00Z',
  }
}

async function stubCommon(page: Page) {
  await page.route('**/api/v1/me', (r: Route) => r.fulfill({ json: ME }))
  await page.route('**/api/v1/transactions/*', (r: Route) => {
    if (r.request().method() === 'PUT') {
      const body = r.request().postDataJSON() as { amount: number; description: string }
      return r.fulfill({ json: savedTransaction(body.amount, body.description ?? '') })
    }
    return r.fulfill({ json: {} })
  })
}

async function pickPhoto(page: Page) {
  await page.setInputFiles('[data-qa="scan-pick"]', {
    name: 'struk.jpg',
    mimeType: 'image/jpeg',
    buffer: TINY_PNG,
  })
}

test('scan: keyakinan tinggi → tersimpan otomatis', async ({ page }) => {
  await stubCommon(page)
  await page.route('**/api/v1/receipts/scan', (r: Route) =>
    r.fulfill({
      json: { amount: 45000, date: '2026-10-24', description: 'WARUNG KOPI NUSANTARA', confidence: 100 },
    }),
  )
  await page.goto('/scan')
  await pickPhoto(page)
  const saved = page.locator('[data-qa="scan-saved"]')
  await expect(saved).toBeVisible()
  await expect(saved).toContainText('45.000')
  await expect(saved).toContainText('WARUNG KOPI NUSANTARA')
  await expect(saved).toContainText('keyakinan 100%')
  await page.screenshot({ path: 'tests/visual/out/scan-saved.png' })
})

test('scan: keyakinan rendah → konfirmasi dulu', async ({ page }) => {
  await stubCommon(page)
  await page.route('**/api/v1/receipts/scan', (r: Route) =>
    r.fulfill({ json: { amount: 45000, date: '2026-10-24', description: 'Toko X', confidence: 30 } }),
  )
  await page.goto('/scan')
  await pickPhoto(page)
  const amount = page.locator('[data-qa="scan-confirm-amount"]')
  await expect(amount).toHaveValue('45000')
  await page.screenshot({ path: 'tests/visual/out/scan-confirm.png' })
  await page.locator('[data-qa="scan-save"]').click()
  await expect(page.locator('[data-qa="scan-saved"]')).toContainText('Toko X')
})

test('scan: OCR gagal → error + coba lagi/manual', async ({ page }) => {
  await stubCommon(page)
  await page.route('**/api/v1/receipts/scan', (r: Route) =>
    r.fulfill({
      status: 422,
      json: { code: 'RECEIPT_UNREADABLE', message: 'Struk tidak terbaca.' },
    }),
  )
  await page.goto('/scan')
  await pickPhoto(page)
  const err = page.locator('[data-qa="scan-error"]')
  await expect(err).toBeVisible()
  await expect(err).toContainText('tidak terbaca')
  await expect(err.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
  await expect(err.getByRole('button', { name: 'Isi manual' })).toBeVisible()
})

test('scan: tanpa foto → dropzone', async ({ page }) => {
  await stubCommon(page)
  await page.goto('/scan')
  await expect(page.locator('[data-qa="scan-dropzone"]')).toBeVisible()
  await page.screenshot({ path: 'tests/visual/out/scan-pick.png' })
})
