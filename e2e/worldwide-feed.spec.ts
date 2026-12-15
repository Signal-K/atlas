import { test, expect, type Page } from '@playwright/test'

async function navigatePrimary(page: Page, name: string) {
  const mobile = page.getByRole('navigation', { name: 'Primary mobile' })
  if (await mobile.isVisible()) {
    const toggle = mobile.locator('.mobile-menu-toggle')
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
    await mobile.getByRole('link', { name, exact: true }).click()
    return
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click()
}

// No location chosen: Atlas must never guess a city, but the Feed still has
// real worldwide content to explore: flagship eclipses and meteor showers,
// moon phases and conjunctions, the Moon now, and the features that work
// before a place is set.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('atlas-manual-location')
    localStorage.removeItem('atlas-onboarding-flow-complete')
  })
  await page.route('**/api/**', route => route.abort())
  await page.route('**/v1/forecast**', route => route.abort())
  await page.goto('/app/hub')
  await expect(page.getByRole('heading', { name: 'Feed', exact: true })).toBeVisible()
})

const flagshipSection = (page: Page) => page.locator('.worldwide-section').filter({ has: page.getByRole('heading', { name: 'Flagship events, worldwide' }) })
const otherSection = (page: Page) => page.locator('.worldwide-section').filter({ has: page.getByRole('heading', { name: 'Also coming up worldwide' }) })

test('no location shows flagship events worldwide, UTC dates and working features', async ({ page }) => {
  const cta = page.locator('.location-cta')
  await expect(cta).toBeVisible()
  await expect(cta.getByRole('button', { name: 'Choose a location' })).toBeVisible()
  await expect(page.locator('.document-tools').getByRole('button')).toContainText('Set location')
  await expect(page.getByText('Melbourne')).toHaveCount(0)

  const flagships = flagshipSection(page)
  await expect(flagships).toBeVisible()
  const flagshipCards = flagships.locator('.worldwide-event')
  await expect(flagshipCards.first()).toBeVisible({ timeout: 15_000 })
  await expect(flagships.locator('.worldwide-event-flagship').first()).toBeVisible()
  await expect(flagships).toContainText('UTC')
  await expect.poll(() => flagshipCards.first().locator('img').evaluate(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true)
  await expect(flagshipCards.first().locator('.news-date-badge')).not.toBeEmpty()
  const showAll = flagships.getByRole('button', { name: /Show all \d+ flagship events/ })
  await expect(showAll).toBeVisible()
  const before = await flagshipCards.count()
  await showAll.click()
  await expect.poll(() => flagshipCards.count()).toBeGreaterThan(before)
  await expect(flagships).toContainText('Sky Pass')

  const showerCard = page.locator('.meteor-feed-card')
  await expect(showerCard).toBeVisible()
  await expect(showerCard).toContainText('Set a location for local dark windows')
  await expect.poll(() => showerCard.locator('img').evaluate(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true)

  const other = otherSection(page)
  await expect(other.locator('.worldwide-event').first()).toBeVisible()
  await expect(other).toContainText('UTC')
  expect(await other.locator('.worldwide-day').count()).toBeGreaterThan(0)
  await expect(other.locator('.feed-day-date').first()).toBeVisible()
  await expect.poll(() => other.locator('.worldwide-event img').first().evaluate(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true)

  const moon = page.locator('.moon-now')
  await expect(moon).toContainText('% illuminated')
  await expect(moon).toContainText('Moon now')

  for (const name of [/Sky Dictionary/, /Collections/, /Skills tree/, /Journal/]) {
    await expect(page.locator('.explore-tile').filter({ hasText: name })).toBeVisible()
  }
  await expect(page.getByText('How to find a target in the sky')).toBeVisible()
  await expect(page.locator('.worldwide-feed .feed-photo-credits a')).toHaveAttribute('href', '/feed/CREDITS.md')

  // Generated worldwide dates open details and can be saved on this device.
  await flagshipCards.first().locator('.feed-suggestion-title').click()
  const dialog = page.getByRole('dialog').first()
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.detail-date')).toContainText('UTC')
  await expect(dialog).toContainText('Worldwide event')
  await expect(dialog.getByRole('button', { name: 'Add to calendar' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Choose a location' }).click()
  await expect(page.getByRole('dialog', { name: 'Your location' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Your location' }).getByRole('button', { name: 'Close', exact: true }).click()

  // Search narrows the global lists instead of hiding them when no location is set.
  const search = page.getByRole('searchbox', { name: 'Search', exact: true })
  await search.fill('eclipse')
  await expect(flagshipCards.first()).toContainText('Eclipse')
  await search.fill('Full Moon')
  await expect(flagshipSection(page)).toHaveCount(0)
  await expect(page.locator('.worldwide-event').first()).toContainText('Full Moon')
  await search.fill('nothing matches this')
  await expect(flagships).toContainText('No worldwide events match “nothing matches this”.')
  await expect(otherSection(page)).toHaveCount(0)
  await search.fill('')

  const dictionaryLink = page.locator('.explore-tile').filter({ hasText: 'Sky Dictionary' })
  await dictionaryLink.click()
  await expect(page).toHaveURL(/\/app\/dictionary$/)
  await expect(page.getByRole('heading', { name: 'Sky Dictionary', exact: true })).toBeVisible()
})

test('meteor showers stay useful without a location and open the location picker', async ({ page }) => {
  await page.locator('.meteor-feed-card').click()
  await expect(page).toHaveURL(/\/app\/showers\//)
  await expect(page.getByRole('heading', { name: 'Meteor showers', exact: true })).toBeVisible()

  const banner = page.locator('.meteor-location-cta')
  await expect(banner).toBeVisible()
  await expect(banner).toContainText('Times show in UTC')
  const card = page.locator('.meteor-card').first()
  await expect(card).toBeVisible()
  await expect(card).toContainText('UTC')
  await expect(card).toContainText('Local dark window needs a location')
  await expect(card).not.toContainText('Location not set')

  await banner.getByRole('button', { name: 'Choose a location' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your location' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Use browser location' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).not.toBeVisible()

  await page.goto('/app/showers')
  await expect(page.locator('.meteor-card').first()).toBeVisible()
  await expect(page.locator('.meteor-year-heading').first()).toBeVisible()
})

test('choosing a location replaces the worldwide feed and restores local shower windows', async ({ page }) => {
  await page.route('**/geocoding-api.open-meteo.com/v1/search**', route => route.fulfill({ json: { results: [{ name: 'Tallinn', latitude: 59.437, longitude: 24.7536, admin1: 'Harju', country: 'Estonia', timezone: 'Europe/Tallinn' }] } }))
  await page.locator('.location-cta').getByRole('button', { name: 'Choose a location' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your location' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('searchbox', { name: 'Search worldwide' }).fill('Tallinn')
  await dialog.getByRole('button', { name: /Tallinn.*Estonia/ }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('.document-tools').getByRole('button')).toContainText('Tallinn')
  await expect(page.locator('.location-cta')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Flagship events, worldwide' })).toHaveCount(0)
  await expect(page.locator('.equipment-filter')).toBeVisible()

  await navigatePrimary(page, 'Meteor showers')
  const card = page.locator('.meteor-card').first()
  await expect(card).toBeVisible()
  await expect(card).toContainText('Activity near Tallinn')
  await expect(card).not.toContainText('Local dark window needs a location')
})

test('worldwide events save to the local calendar and show UTC across Calendar and Collections', async ({ page }) => {
  const flagshipCards = flagshipSection(page).locator('.worldwide-event')
  await expect(flagshipCards.first()).toBeVisible({ timeout: 15_000 })
  const first = flagshipCards.first()
  const title = (await first.locator('.feed-suggestion-title').textContent())!.trim()
  await first.getByRole('button', { name: /^Add .* to calendar$/ }).click()
  await expect(first.getByRole('button', { name: /^Remove .* from calendar$/ })).toBeVisible()

  await navigatePrimary(page, 'Calendar')
  await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible()
  await expect(page.getByText('Times show in UTC until you choose a location.')).toBeVisible()
  await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible()
  await expect(page.locator('.event-data').first()).toContainText('UTC')

  await navigatePrimary(page, 'Collections')
  await expect(page.getByRole('heading', { name: 'Collections', exact: true })).toBeVisible()
  const meteors = page.locator('.collection-tile').filter({ hasText: 'Meteors & fireballs' })
  await expect(meteors).toBeVisible()
  await expect(meteors).not.toContainText('0 events')
  await meteors.click()
  await expect(page.getByRole('heading', { name: 'Meteors & fireballs', exact: true })).toBeVisible()
  await expect(page.locator('.category-results .feed-suggestion-title').first()).toBeVisible()
})

test('a catalogue event keeps its worldwide card and saves from the no-location feed', async ({ page }) => {
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    const start = new Date(Date.now() + 3 * 86_400_000)
    await db.skyEvents.put({
      id: 'catalogue-moon-fixture',
      kind: 'moon_phase',
      target: 'moon',
      title: 'Catalogue Moon Night',
      description: 'A catalogue fixture for the worldwide feed.',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 6 * 3_600_000).toISOString(),
      updatedAt: new Date().toISOString(),
    })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Feed', exact: true })).toBeVisible()
  const card = page.locator('.worldwide-event').filter({ hasText: 'Catalogue Moon Night' })
  await expect(card).toBeVisible({ timeout: 15_000 })
  await card.getByRole('button', { name: 'Add Catalogue Moon Night to calendar' }).click()
  await expect(card.getByRole('button', { name: 'Remove Catalogue Moon Night from calendar' })).toBeVisible()

  await navigatePrimary(page, 'Calendar')
  await expect(page.getByRole('button', { name: 'Catalogue Moon Night', exact: true })).toBeVisible()
})
