import { expect, test } from '@playwright/test'

const EMAIL = process.env['PET_EMAIL'] ?? 'pemilik@example.com'
const PASSWORD = process.env['PET_PASSWORD'] ?? 'rahasia-baru-98765'

test('bisa login dari HP lalu melihat halaman utama', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Personal Expense Tracker' })).toBeVisible()

  await page.getByLabel('Email').fill(EMAIL)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page.getByRole('heading', { name: 'Hari Ini' })).toBeVisible()
  await expect(page.getByRole('navigation')).toBeVisible()
})

test('menolak password salah dengan pesan yang jelas', async ({ page }) => {
  await page.goto('/masuk')

  await page.getByLabel('Email').fill(EMAIL)
  await page.getByLabel('Password').fill('password-salah-sekali')
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page.getByRole('alert')).toContainText('Email atau password salah')
})

test('halaman pengaturan menampilkan profil pengguna', async ({ page }) => {
  await page.goto('/masuk')
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk' }).click()

  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible()
  await expect(page.getByText(EMAIL)).toBeVisible()
})
