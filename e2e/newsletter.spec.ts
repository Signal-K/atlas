import { expect, test } from '@playwright/test'

test('guests can open Week Ahead from Feed and navigate both sent issues', async ({ page }) => {
  await page.goto('/app/hub')
  await page.getByRole('link', { name: 'Atlas Week Ahead' }).click()
  await expect(page.getByRole('heading', { name: 'Atlas Week Ahead' })).toBeVisible()
  await page.getByRole('link', { name: 'Geminids and local skies' }).click()
  await expect(page.getByRole('heading', { name: 'Geminids and local skies' })).toBeVisible()
  await page.getByRole('navigation', { name: 'In this issue' }).getByRole('link', { name: 'Melbourne / AEDT' }).click()
  await expect(page).toHaveURL(/#melbourne$/)
  await expect(page.getByRole('heading', { name: 'Melbourne / AEDT' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Geminids and local skies' })).toBeVisible()
  await page.getByRole('link', { name: 'All issues' }).click()
  await page.getByRole('link', { name: 'New Moon and early Geminids' }).click()
  await expect(page.getByRole('heading', { name: 'Deep-sky observations' })).toBeVisible()
})

test('failed archive fetch can be retried and missing issues can go back', async ({ page }) => {
  await page.route('**/newsletter/archive-v1.json', route => route.fulfill({ status: 503 }))
  await page.goto('/app/newsletter/2099-01-01')
  await expect(page.getByRole('alert')).toContainText('Couldn’t load the newsletter archive.')
  await page.unroute('**/newsletter/archive-v1.json')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('This issue isn’t available.')).toBeVisible()
  await page.getByRole('link', { name: 'All issues' }).click()
  await expect(page.getByRole('link', { name: 'Geminids and local skies' })).toBeVisible()
})
