import { test, expect } from '@playwright/test'
import { seedSignedInUser } from './support/auth'

async function prepare(page: import('@playwright/test').Page, clouds: number) {
  await seedSignedInUser(page)
  await page.addInitScript(() => {
    localStorage.setItem('atlas-manual-location', JSON.stringify({ name: 'Tallinn', lat: 59.437, lon: 24.7536, timeZone: 'Europe/Tallinn' }))
  })
  await page.clock.setFixedTime(new Date('2026-11-15T14:00:00Z'))
  await page.route('**/api/**', route => route.abort())
  await page.route('**/v1/forecast**', route => route.fulfill({ json: { timezone: 'Europe/Tallinn', daily: { time: ['2026-11-15'], cloud_cover_mean: [clouds], precipitation_probability_mean: [5] } } }))
  await page.goto('/app/hub')
}

test('Tallinn photo planner ranks targets and changes instructions with gear', async ({ page }) => {
  await prepare(page, 15)
  const gear = page.getByRole('group', { name: 'Your gear' })
  await page.getByText('Photo ideas', { exact: true }).click()
  const planner = page.getByRole('region', { name: 'Tonight’s photo planner' })
  await expect(planner).toContainText('Tallinn')
  await expect(planner.locator('.planner-verdict')).toContainText('Go')
  await expect(planner.locator('.briefing-heading small')).not.toContainText('Phone + scope')
  const targets = planner.locator('details')
  expect(await targets.count()).toBeGreaterThan(0)
  await targets.first().locator('summary').click()
  await expect(targets.first()).toContainText('How to shoot it')
  await expect(targets.first()).toContainText(/phone|tripod/i)
  await gear.getByRole('button', { name: 'Telescope', exact: true }).click()
  await expect(planner.locator('.briefing-heading small')).toContainText('Phone + scope')
  const first = planner.locator('details').first()
  if (!(await first.evaluate(el => (el as HTMLDetailsElement).open))) await first.locator('summary').click()
  await expect(first).toContainText(/scope|adapter|phone/i)
  await page.reload()
  await expect(page.getByRole('group', { name: 'Your gear' }).getByRole('button', { name: 'Telescope', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('clouded-out forecast is a no-go, without hiding targets', async ({ page }) => {
  await prepare(page, 95)
  await page.getByText('Photo ideas', { exact: true }).click()
  const planner = page.getByRole('region', { name: 'Tonight’s photo planner' })
  await expect(planner.locator('.planner-verdict')).toContainText('No-go')
  expect(await planner.locator('details').count()).toBeGreaterThan(0)
})

test('the sampled Tallinn list stays above the horizon and within darkness', async ({ page }) => {
  await prepare(page, 15)
  await page.getByText('Photo ideas', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'Tonight’s photo planner' })).toBeVisible()
  const targets = await page.evaluate(async () => {
    const { buildPhotoTargets } = await import('/src/lib/photoPlanner.ts')
    const { getSolarSystemObjects } = await import('/src/lib/skyMapLayers.ts')
    const now = new Date('2026-11-15T14:00:00Z')
    return buildPhotoTargets(59.437, 24.7536, now, 'Europe/Tallinn', 'smart_scope', 20).map(target => ({
      ...target,
      sun: getSolarSystemObjects(new Date(target.bestTime), 59.437, 24.7536).find(object => object.id === 'sun')?.altitudeDeg,
    }))
  })
  expect(targets.length).toBeGreaterThan(0)
  for (const target of targets) {
    expect(new Date(target.bestTime).getTime()).toBeGreaterThanOrEqual(new Date('2026-11-15T14:00:00Z').getTime())
    expect(new Date(target.bestTime).getTime()).toBeLessThanOrEqual(new Date('2026-11-16T04:00:00Z').getTime())
    expect(target.sun).toBeLessThanOrEqual(target.kind === 'milky_way' ? -18 : ['star_trails', 'deep_sky'].includes(target.kind) ? -12 : -6)
    if (target.altitude !== null) expect(target.altitude).toBeGreaterThanOrEqual(target.kind === 'milky_way' ? 15 : 20)
    expect(target.howTo.length).toBeGreaterThan(20)
  }
})

test('unavailable weather stays unknown instead of claiming a go decision', async ({ page }) => {
  await seedSignedInUser(page)
  await page.addInitScript(() => localStorage.setItem('atlas-manual-location', JSON.stringify({ name: 'Tallinn', lat: 59.437, lon: 24.7536, timeZone: 'Europe/Tallinn' })))
  await page.clock.setFixedTime(new Date('2026-11-15T14:00:00Z'))
  await page.route('**/api/**', route => route.abort())
  await page.route('**/v1/forecast**', route => route.fulfill({ status: 503 }))
  await page.goto('/app/hub')
  await page.getByText('Photo ideas', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'Tonight’s photo planner' }).locator('.planner-verdict')).toContainText('Forecast unavailable')
})

test('midnight sun does not produce night-sky targets', async ({ page }) => {
  await prepare(page, 15)
  const targets = await page.evaluate(async () => {
    const { buildPhotoTargets } = await import('/src/lib/photoPlanner.ts')
    return buildPhotoTargets(78.223, 15.646, new Date('2026-06-15T12:00:00Z'), 'Arctic/Longyearbyen', 'phone', 10)
  })
  expect(targets).toEqual([])
})
