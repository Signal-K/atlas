import { test, expect } from '@playwright/test'
import { seedSignedInUser } from './support/auth'

test('journal keeps offline entries and reports failed refresh until a real retry succeeds', async ({ page, context }) => {
  await seedSignedInUser(page)
  let fail = true
  let writes = 0
  let record: Record<string, unknown> | undefined
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.includes('/atlas_observations/records')) {
      if (fail) return route.fulfill({ status: 503, json: { message: 'Test transport unavailable' } })
      if (request.method() === 'POST') {
        writes++
        record = { ...request.postDataJSON(), id: 'journalfixture1', collectionName: 'atlas_observations' }
        return route.fulfill({ json: record })
      }
      return route.fulfill({ json: { items: record ? [record] : [], page: 1, perPage: 500, totalPages: 1, totalItems: record ? 1 : 0 } })
    }
    if (path.includes('/sky_events/records') && fail) return route.fulfill({ status: 503, json: { message: 'Test transport unavailable' } })
    if (path.endsWith('/records')) return route.fulfill({ json: { items: [], page: 1, perPage: 500, totalPages: 1, totalItems: 0 } })
    return route.abort()
  })
  await page.route('**/v1/forecast**', route => route.abort())
  const navigate = async (desktopName: string, mobileName = desktopName) => {
    const mobile = page.getByRole('navigation', { name: 'Primary mobile' })
    const nav = await mobile.isVisible() ? mobile : page.getByRole('navigation', { name: 'Primary', exact: true })
    await nav.getByRole('link', { name: nav === mobile ? mobileName : desktopName, exact: true }).click()
  }
  await page.goto('/app/hub')
  await expect(page.getByText('Could not refresh your sky.', { exact: false })).toBeVisible()
  await navigate('Journal')
  await expect(page.getByText('Could not refresh your journal.', { exact: false })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('You’re offline.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Add entry' }).click()
  const dialog = page.getByRole('dialog', { name: 'New journal entry' })
  await dialog.getByLabel('What did you observe?').fill('Offline Moon')
  await dialog.getByLabel('Notes').fill('Kept even when connection fails.')
  await dialog.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByText('1 journal entry saved on this device', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Offline Moon' })).toBeVisible()
  expect(writes).toBe(0)
  await context.setOffline(false)
  await expect(page.getByText('Could not refresh your journal.', { exact: false })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Kept even when connection fails.')).toBeVisible()
  await expect(page.getByText('1 journal entry saved on this device', { exact: false })).toBeVisible()
  const retry = page.getByRole('button', { name: 'Retry refresh' })
  await expect(retry).toBeEnabled()
  await expect(page.getByText('Could not refresh your journal.', { exact: false })).toBeVisible()
  fail = false
  await retry.click()
  await expect(page.getByText('1 journal entry saved on this device', { exact: false })).toHaveCount(0)
  await expect(page.getByText('Could not refresh your journal.', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Offline Moon' })).toHaveCount(1)
  expect(writes).toBe(1)
  await navigate('Feed', 'Tonight')
  await expect(page.getByText('Could not refresh your sky.', { exact: false })).toHaveCount(0)
  await navigate('Journal')
  await page.reload()
  await expect(page.getByText('Kept even when connection fails.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Offline Moon' })).toHaveCount(1)
  expect(writes).toBe(1)
})
