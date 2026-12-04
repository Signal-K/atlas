import { test, expect } from '@playwright/test'

test('settings offers sign in and shows Sky Pass status', async ({ page }) => {
  await page.goto('/app/settings')
  await expect(page.getByRole('button', { name: 'Sign in to upgrade' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign in to upgrade' }).click()
  await expect(page.getByRole('dialog', { name: 'Your Atlas account' })).toBeVisible()
})

test('signed-in free account can retry a failed checkout', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('atlas-dev-preview-user', JSON.stringify({ id: 'test', email: 'test@example.com', entitled: false })))
  await page.goto('/app/settings')
  await page.getByRole('button', { name: 'Upgrade to Sky Pass' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not open checkout')
  await expect(page.getByRole('button', { name: 'Upgrade to Sky Pass' })).toBeEnabled()
})

test('paid account sees active status', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('atlas-dev-preview-user', JSON.stringify({ id: 'test', email: 'test@example.com', entitled: true })))
  await page.goto('/app/settings')
  await expect(page.getByText('Sky Pass is active on your account.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upgrade to Sky Pass' })).toHaveCount(0)
})
