import { expect, test } from '@playwright/test'

const EMAIL = process.env['PET_EMAIL'] ?? 'pemilik@example.com'
const PASSWORD = process.env['PET_PASSWORD'] ?? 'rahasia-baru-98765'

// URUTAN PENTING: tes "password salah" WAJIB paling akhir — kegagalan login memicu
// delay-progresif per-email di LoginRateLimiter (500ms×2^n, reset saat sukses). Diletakkan di
// tengah, ia membuat 429 pada login tes berikutnya (pernah bikin "halaman pengaturan" timeout).

test('bisa login dari HP lalu melihat halaman utama', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()

  await page.getByLabel('Email', { exact: true }).fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page.getByRole('heading', { name: 'Hari Ini', exact: true })).toBeVisible()
  await expect(page.getByRole('navigation')).toBeVisible()
})

test('halaman pengaturan menampilkan profil pengguna', async ({ page }) => {
  await page.goto('/masuk')
  await page.getByLabel('Email', { exact: true }).fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()

  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible()
  await expect(page.getByText(EMAIL)).toBeVisible()
})

test('logout langsung ke halaman login lalu bisa login lagi tanpa reload', async ({ page }) => {
  await page.goto('/masuk')
  await page.getByLabel('Email', { exact: true }).fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page.getByRole('heading', { name: 'Hari Ini', exact: true })).toBeVisible()

  await page.goto('/pengaturan')
  await page.getByRole('button', { name: 'Keluar' }).click()

  await expect(page).toHaveURL(/\/masuk$/)
  await expect(page.getByRole('button', { name: 'Masuk' })).toBeVisible()

  await page.getByLabel('Email', { exact: true }).fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page.getByRole('heading', { name: 'Hari Ini', exact: true })).toBeVisible()
})

test('menolak password salah dengan pesan yang jelas', async ({ page }) => {
  await page.goto('/masuk')

  await page.getByLabel('Email', { exact: true }).fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill('password-salah-sekali')
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page.getByRole('alert')).toContainText('Email atau password salah')
})
