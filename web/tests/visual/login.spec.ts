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

function parseRgb(value: string): [number, number, number] {
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
}

function luminance(rgb: [number, number, number]): number {
  const channel = (raw: number) => {
    const s = raw / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2])
}

/** Rasio kontras WCAG antara dua warna `rgb()` (>= 4.5 untuk teks normal). */
function contrastRatio(foreground: string, background: string): number {
  const a = luminance(parseRgb(foreground))
  const b = luminance(parseRgb(background))
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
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

test('mode gelap default — prefers-color-scheme tanpa localStorage', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await stubSession(page)
  await page.goto('/masuk')
  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  )
  expect(isDark).toBe(true)
  await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()
})

test('placeholder mode terang punya kontras >= 4.5:1', async ({ page }) => {
  await setTheme(page, 'light')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.locator('#email')).toBeVisible()
  const colors = await page.evaluate(() => {
    const input = document.querySelector('#email') as HTMLInputElement
    return {
      placeholder: getComputedStyle(input, '::placeholder').color,
      background: getComputedStyle(input).backgroundColor,
    }
  })
  expect(contrastRatio(colors.placeholder, colors.background)).toBeGreaterThanOrEqual(4.5)
})

test('ikon mata tidak menutupi teks password yang ditampilkan', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  await page.locator('#password').fill('rahasia-super-panjang-123456789')
  await page.getByRole('button', { name: 'Tampilkan password' }).click()
  // Area teks harus menyisakan ruang untuk tombol mata (40px) + jeda.
  const paddingRight = await page
    .locator('#password')
    .evaluate((el) => Number.parseFloat(getComputedStyle(el).paddingRight))
  expect(paddingRight).toBeGreaterThanOrEqual(56)
})

test('ilustrasi disembunyikan di layar sempit (< 360px)', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-title"]')).toBeVisible()
  await expect(page.locator('[data-qa="login-illustration"]')).toBeHidden()
})

test('latar diam — tidak ada animasi drift', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-backdrop"]')).toBeVisible()
  const animationName = await page
    .locator('[data-qa="login-backdrop"] > div')
    .evaluate((el) => getComputedStyle(el).animationName)
  expect(animationName).toBe('none')
})

test('layout stabil saat tinggi viewport berubah (toolbar iOS)', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-shell"]')).toBeVisible()
  // `svh` = tinggi viewport terkecil → tidak berubah saat toolbar iOS muncul/hilang.
  const className = await page.locator('[data-qa="login-shell"]').getAttribute('class')
  expect(className).toContain('min-h-svh')
  expect(className).not.toContain('min-h-dvh')
  // Gelombang bawah berukuran tetap (px), bukan persentase dari tinggi viewport.
  const waveHeight = await page
    .locator('[data-qa="login-waves-bottom"]')
    .evaluate((el) => getComputedStyle(el).height)
  expect(waveHeight).toBe('140px')
})

test('latar menutupi seluruh layar sampai tepi (notch & poni iPhone)', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-shell"]')).toBeVisible()
  const cover = await page.evaluate(() => {
    const root = document.querySelector('[data-qa="login-shell"]')
    const backdrop = document.querySelector('[data-qa="login-backdrop"]')
    if (!root || !backdrop) throw new Error('shell/backdrop tidak ditemukan')
    return {
      rootHeight: root.getBoundingClientRect().height,
      backdropHeight: backdrop.getBoundingClientRect().height,
      viewport: window.innerHeight,
    }
  })
  expect(cover.rootHeight).toBeGreaterThanOrEqual(cover.viewport)
  expect(cover.backdropHeight).toBeGreaterThanOrEqual(cover.viewport)
})

test('status bar iOS tembus penuh di mode gelap', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  const style = await page
    .locator('meta[name="apple-mobile-web-app-status-bar-style"]')
    .getAttribute('content')
  expect(style).toBe('black-translucent')
})

test('mode terang: status bar tembus + pita biru di belakang status bar', async ({ page }) => {
  await setTheme(page, 'light')
  await stubSession(page)
  await page.goto('/masuk')
  await expect(page.locator('[data-qa="login-shell"]')).toBeVisible()
  const style = await page
    .locator('meta[name="apple-mobile-web-app-status-bar-style"]')
    .getAttribute('content')
  expect(style).toBe('black-translucent')
  const band = await page.locator('[data-qa="login-status-band"]').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { image: cs.backgroundImage, height: cs.height }
  })
  expect(band.image).toContain('gradient')
})

test('mode gelap: tanpa pita status bar tambahan', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  const image = await page
    .locator('[data-qa="login-status-band"]')
    .evaluate((el) => getComputedStyle(el).backgroundImage)
  expect(image).toBe('none')
})

test('tombol masuk menyala hanya setelah kedua field terisi', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  const cta = page.locator('[data-qa="login-submit"]')
  await expect(cta).toBeDisabled()
  await page.locator('#email').fill('budi@example.com')
  await expect(cta).toBeDisabled()
  await page.locator('#password').fill('rahasia-super-panjang')
  await expect(cta).toBeEnabled()
  const isLit = await cta.evaluate((el) => {
    const style = getComputedStyle(el)
    return style.backgroundImage.includes('gradient') && style.boxShadow !== 'none'
  })
  expect(isLit).toBe(true)
})

test('error validasi menggeser tombol masuk', async ({ page }) => {
  await setTheme(page, 'dark')
  await stubSession(page)
  await page.goto('/masuk')
  const cta = page.locator('[data-qa="login-submit"]')
  const before = await cta.boundingBox()
  // Email tidak valid → zod gagal → pesan muncul di slot error (tinggi tetap).
  await page.locator('#email').fill('bukan-email')
  await page.locator('#password').fill('rahasia-super-panjang')
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page.getByRole('alert').first()).toBeVisible()
  const after = await cta.boundingBox()
  if (!before || !after) throw new Error('tombol masuk tidak terukur')
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(4)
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

test('pengalih tema: ganti tema, pilihan tersimpan setelah reload', async ({ page }) => {
  await stubSession(page)
  await page.goto('/masuk')
  const toggle = page.locator('[data-qa="auth-theme-toggle"]')
  await expect(toggle).toBeVisible()

  await toggle.getByRole('button', { name: 'Terang' }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pet.theme'))).toBe('light')
  await expect(toggle.getByRole('button', { name: 'Terang' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.reload()
  await expect(toggle.getByRole('button', { name: 'Terang' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  )
  expect(isDark).toBe(false)
})

test('login responsif tanpa overflow 320–1440 di kedua tema', async ({ page }) => {
  await stubSession(page)
  for (const mode of ['dark', 'light'] as const) {
    await setTheme(page, mode)
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/masuk')
      await page.waitForTimeout(200)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `${mode} @${width}px`).toBeLessThanOrEqual(0)
    }
  }
})
