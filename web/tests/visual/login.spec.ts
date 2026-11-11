import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * QA visual halaman masuk — desain baru (revisi 2026-11-11).
 * Mode gelap & terang + responsif 320–1440 tanpa overflow horizontal.
 * API `/me` di-stub 401 supaya halaman login tampil tanpa server.
 */

const OUT = 'tests/visual/out'

async function stubSession(page: Page) {
  await page.route('**/api/v1/me', (route: Route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED', message: 'Tidak terautentikasi.' } }),
  )
}

async function setTheme(page: Page, mode: 'light' | 'dark') {
  await page.addInitScript((value) => {
    localStorage.setItem('pet.theme', value)
  }, mode)
  await page.emulateMedia({ colorScheme: mode })
}

test('login mode gelap — sesuai referensi', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()
  await expect(page.locator('[data-qa="login-brand"]')).toBeVisible()
  await expect(page.locator('[data-qa="login-title"]')).toBeVisible()
  await expect(page.locator('[data-qa="login-illustration"]')).toBeVisible()
  await expect(page.locator('[data-qa="login-field"]')).toHaveCount(2)
  await page.screenshot({ path: `${OUT}/login-dark.png` })
  await page.screenshot({ path: `${OUT}/login-dark-full.png`, fullPage: true })
})

test('login mode terang', async ({ page }) => {
  await setTheme(page, 'light')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()
  await expect(page.locator('[data-qa="login-input"]').first()).toBeVisible()
  await page.screenshot({ path: `${OUT}/login-light.png` })
  await page.screenshot({ path: `${OUT}/login-light-full.png`, fullPage: true })
})

test('login desktop dua kolom', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-panel"]')).toBeVisible()
  await page.screenshot({ path: `${OUT}/login-desktop.png` })
})

test('reset password memakai shell yang sama', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/reset-password')
  await expect(page.getByRole('heading', { name: 'Atur ulang password' })).toBeVisible()
  await expect(page.locator('[data-qa="login-brand"]')).toBeVisible()
  await expect(page.locator('[data-qa="login-panel"]')).toBeVisible()
  await page.screenshot({ path: `${OUT}/reset-dark.png` })
})

test('login responsif tanpa overflow 320–1440', async ({ page }) => {  await setTheme(page, 'dark')
  await stubSession(page)
  for (const width of [320, 390, 640, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/masuk')
    await page.waitForTimeout(200)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, `@${width}px`).toBeLessThanOrEqual(0)
  }
})
