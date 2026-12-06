import { test, expect } from '@playwright/test'

test('development workbench lets sky components be inspected separately', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('atlas-manual-location', JSON.stringify({ name: 'Tallinn', lat: 59.437, lon: 24.7536, timeZone: 'Europe/Tallinn' }))
  })
  await page.route('**/api/**', route => route.abort())
  await page.route('**/v1/forecast**', route => route.fulfill({ json: { timezone: 'Europe/Tallinn', daily: { time: [], cloud_cover_mean: [], precipitation_probability_mean: [] } } }))
  await page.goto('/app/inspect')
  await expect(page.getByRole('heading', { name: 'Component workbench' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Daily observing focus' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'One thing to see' }).uncheck()
  await expect(page.getByRole('region', { name: 'Daily observing focus' })).toHaveCount(0)
  const guide = page.locator('[data-component="sky-navigation-guide"] [aria-label="Sky navigation guide"]')
  await expect(guide).toBeVisible()
  await guide.locator('summary').click()
  await expect(guide).toContainText('Zenith')
  await expect(guide).toContainText('Azimuth')
})
