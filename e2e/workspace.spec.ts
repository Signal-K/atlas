import { test, expect } from '@playwright/test'
import { seedSignedInUser } from './support/auth'

test.beforeEach(async ({ page }) => {
  await seedSignedInUser(page)
  await page.route('**/api/**', route => route.abort())
  await page.route('**/v1/forecast**', route => route.fulfill({ json: { timezone: 'Europe/Tallinn', daily: { time: [new Date().toISOString().slice(0, 10)], cloud_cover_mean: [22], precipitation_probability_mean: [7] } } }))
  await page.goto('/app/hub')
  await expect(page.getByRole('heading', { name: 'Feed', exact: true })).toBeVisible()
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    await db.skyEvents.put({ id: 'workspace-meteor', kind: 'meteor_shower', target: 'perseids', title: 'An evening of shooting stars', description: 'Find a dark spot and give your eyes time to adjust.', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 86400000).toISOString(), updatedAt: new Date().toISOString() })
  })
  await page.reload()
})

async function navigatePrimary(page: import('@playwright/test').Page, name: string) {
  const mobile = page.getByRole('navigation', { name: 'Primary mobile' })
  if (await mobile.isVisible()) {
    const toggle = mobile.locator('.mobile-menu-toggle')
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
    await mobile.getByRole('link', { name, exact: true }).click()
    return
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click()
}

test('feed saves into calendar, persists, and exposes event details', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByText('More targets and events', { exact: false }).click()
  await page.getByRole('button', { name: 'Add An evening of shooting stars to calendar' }).click()
  await page.goto('/app/calendar')
  await expect(page.getByRole('button', { name: 'An evening of shooting stars', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'An evening of shooting stars', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'An evening of shooting stars' })
  await expect(dialog).toContainText('Find a dark spot')
  await dialog.getByRole('button', { name: 'Remove from calendar' }).click()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByText('Nothing saved yet.')).toBeVisible()
  await page.getByRole('button', { name: 'All events', exact: true }).click()
  await expect(page.getByRole('button', { name: 'An evening of shooting stars', exact: true })).toBeVisible()
})

test('collections open a filtered feed and search narrows the results', async ({ page }) => {
  await page.getByRole('group', { name: 'Your gear' }).getByRole('button', { name: 'Binoculars', exact: true }).click()
  await page.goto('/app/events')
  await page.getByRole('button', { name: /Meteors & fireballs/ }).click()
  await expect(page.getByRole('heading', { name: 'Meteors & fireballs', exact: true })).toBeVisible()
  await page.getByText('More targets and events', { exact: false }).click()
  await expect(page.getByRole('button', { name: 'An evening of shooting stars', exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('nothing matches this')
  await expect(page.getByText('No additional targets or events match this gear and search.')).toBeVisible()
})

test('journal saves a real local entry and the layout works on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileNavigation = page.getByRole('navigation', { name: 'Primary mobile' })
  await mobileNavigation.getByRole('button', { name: 'Menu' }).click()
  await mobileNavigation.getByRole('link', { name: 'Journal', exact: true }).click()
  await page.getByRole('button', { name: 'Add entry' }).click()
  const dialog = page.getByRole('dialog', { name: 'New journal entry' })
  await dialog.getByLabel('What did you observe?').fill('Moon over Tallinn')
  await dialog.getByLabel('Notes').fill('A clear patch between the clouds.')
  await dialog.getByRole('button', { name: 'Save entry' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('heading', { name: 'Moon over Tallinn' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('A clear patch between the clouds.')).toBeVisible()
  await page.goto('/app/history')
  await expect(page).toHaveURL(/\/app\/journal$/)
  await expect(page.getByRole('heading', { name: 'Moon over Tallinn' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Primary mobile' }).getByRole('button').click()
  await page.getByRole('navigation', { name: 'Primary mobile' }).getByRole('link', { name: 'Skills tree' }).click()
  await expect(page.locator('.skill-node').first()).toContainText('Experienced')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})


test('sidebar has only the requested destinations and skills and history use journal evidence', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  const navigation = page.getByRole('navigation', { name: 'Primary' })
  const destinations = [
    ['Atlas home', '/app/hub'],
    ['Feed', '/app/hub'],
    ['Dictionary', '/app/dictionary'],
    ['Meteor showers', '/app/showers'],
    ['Journal', '/app/journal'],
    ['Skills tree', '/app/skills'],
    ['Settings', '/app/settings'],
  ] as const
  await expect(navigation.getByRole('link')).toHaveCount(destinations.length)
  for (const [name, href] of destinations) {
    const link = navigation.getByRole('link', { name, exact: true })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', href)
  }
  await expect(page.locator('.save-checkbox, input[type="checkbox"]')).toHaveCount(0)
  await navigation.getByRole('link', { name: 'Skills tree' }).click()
  await expect(page.getByRole('heading', { name: 'Skills tree', exact: true })).toBeVisible()
  await expect(page.getByText('Log a night outside', { exact: true })).toBeVisible()
  await page.goto('/app/history')
  await expect(page).toHaveURL(/\/app\/journal$/)
  await expect(page.getByText('Your observing nights, in order. Photos and past-night check-ins stay with each entry.')).toBeVisible()
  await navigation.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Change location' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sky Pass', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upgrade to Sky Pass', exact: true })).toBeVisible()
})


test('sidebar collapse persists and the feed shows source metrics with equipment filters', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(page.getByRole('region', { name: "Tonight's scorecard" })).toContainText('22%')
  await expect(page.getByRole('region', { name: "Tonight's scorecard" })).toContainText('7%')
  await page.getByText('Seven-night forecast', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'Seven-night forecast' })).toContainText('22%')
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(page.locator('.atlas-workspace')).toHaveClass(/rail-collapsed/)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    await db.skyEvents.put({ id: 'scope-only', kind: 'telescope_target', target: 'saturn', title: 'Saturn through a telescope', description: 'Scope-only test event.', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 86400000).toISOString(), updatedAt: new Date().toISOString() })
  })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Saturn through a telescope', exact: true })).toHaveCount(0)
  const equipmentFilter = page.getByRole('group', { name: 'Your gear' })
  await equipmentFilter.getByRole('button', { name: 'Large scope', exact: true }).click()
  await page.getByText('More targets and events', { exact: false }).click()
  const moreDetails = page.locator('#feed-more')
  await expect(moreDetails).toHaveAttribute('open', '')
  const showMore = moreDetails.getByRole('button', { name: /Show \d+ more/ })
  if (await showMore.isVisible()) await showMore.click()
  await expect(page.getByRole('button', { name: 'Saturn through a telescope', exact: true })).toBeVisible()
  await equipmentFilter.getByRole('button', { name: 'Naked eye', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saturn through a telescope', exact: true })).toHaveCount(0)
})

test('mobile navigation is labeled, keyboard accessible, and full width at the responsive breakpoints', async ({ page }) => {
  const mobileNavigation = page.getByRole('navigation', { name: 'Primary mobile' })
  const menuButton = mobileNavigation.locator('.mobile-menu-toggle')
  const menuPanel = mobileNavigation.locator('#mobile-primary-links')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(mobileNavigation).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Primary', exact: true })).toBeHidden()
  await expect(page.locator('.workspace-rail')).toBeHidden()
  await menuButton.click()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  await expect(menuPanel).toBeVisible()
  const feedLink = menuPanel.getByRole('link', { name: 'Feed', exact: true })
  await expect(feedLink).toHaveAttribute('aria-current', 'page')
  await expect(feedLink).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menuPanel).toBeHidden()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  await expect(menuButton).toBeFocused()

  await menuButton.click()
  await menuPanel.getByRole('link', { name: 'Journal', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/journal$/)
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible()
  await expect(menuPanel).toBeHidden()
  await expect(mobileNavigation.getByRole('button', { name: 'Menu' })).toBeFocused()
  await mobileNavigation.getByRole('button', { name: 'Menu' }).click()
  await expect(menuPanel.getByRole('link', { name: 'Journal', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(page).toHaveURL(/\/app\/hub$/)
  await expect(page.getByRole('heading', { name: 'Feed', exact: true })).toBeVisible()
  await expect(menuPanel).toBeHidden()

  for (const width of [320, 390, 768, 900, 901, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const compact = width <= 900
    if (compact) {
      await expect(mobileNavigation).toBeVisible()
      await expect(page.locator('.workspace-rail')).toBeHidden()
      const documentBox = await page.locator('.workspace-document').boundingBox()
      expect(documentBox?.x).toBe(0)
      expect(documentBox?.width).toBeLessThanOrEqual(width)
    } else {
      await expect(mobileNavigation).toBeHidden()
      await expect(page.getByRole('navigation', { name: 'Primary', exact: true })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Journal', exact: true })).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal overflow at ${width}px`).toBe(true)
  }
})

test('daily focus selects a calculated target for each observing day', async ({ page }) => {
  const focus = page.getByRole('region', { name: 'Daily observing focus' })
  await expect(focus.getByRole('heading', { name: 'One thing to see' })).toBeVisible()
  await expect(focus.getByRole('heading', { level: 3 })).not.toBeEmpty()
  await expect(focus.getByRole('button', { name: 'View target details' })).toBeVisible()
  await expect(focus.getByRole('button', { name: 'See more tonight' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Your gear' }).getByRole('button')).toHaveCount(4)
})

test('the unified night list follows stored gear and existing event interests', async ({ page }) => {
  const focus = page.getByRole('region', { name: 'Daily observing focus' })
  const gear = page.getByRole('group', { name: 'Your gear' })
  await expect(focus.locator('h3')).not.toBeEmpty()
  const nakedEyePick = await focus.locator('h3').innerText()
  await gear.getByRole('button', { name: 'Binoculars' }).click()
  await expect.poll(() => focus.locator('h3').innerText()).not.toBe(nakedEyePick)
  await expect(gear.getByRole('button', { name: 'Binoculars' })).toHaveAttribute('aria-pressed', 'true')

  await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    await db.favourites.put({ id: 'feed-interest-meteors', userId: 'e2e-user', kind: 'event_type', value: 'meteor_shower' })
    for (const [id, title] of [['e2e-aurora', 'Aurora watch'], ['e2e-comet', 'Comet glimpse'], ['e2e-lunar', 'Moonrise']]) {
      await db.skyEvents.put({ id, kind: 'meteor_shower', target: id, title, description: 'Additional fixture target.', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 86400000).toISOString(), updatedAt: new Date().toISOString() })
    }
    window.dispatchEvent(new Event('atlas:event-preferences-changed'))
  })
  await page.reload()
  await gear.getByRole('button', { name: 'Binoculars' }).click()
  await page.getByText('More targets and events', { exact: false }).click()
  const more = page.getByRole('region', { name: 'Additional targets and events' })
  const meteor = more.getByRole('article').filter({ hasText: 'An evening of shooting stars' })
  await expect(meteor.getByText('From your interests')).toBeVisible()
  const titles = await more.locator('.feed-suggestion-title').allInnerTexts()
  expect(new Set(titles).size).toBe(titles.length)
  const showMore = more.getByRole('button', { name: /Show \d+ more/ })
  await expect(showMore).toBeVisible()
  await showMore.click()
  await expect(more.getByRole('article')).toHaveCount(await more.locator('.feed-suggestion-title').count())
})

test('education checks understanding and preserves lesson progress', async ({ page }) => {
  await navigatePrimary(page, 'Skills tree')
  const lessons = page.getByRole('region', { name: 'Learn the sky' })
  await lessons.getByText('Let your eyes adjust', { exact: true }).click()
  await lessons.getByRole('button', { name: 'Keep checking a bright phone screen' }).click()
  await expect(lessons.getByRole('status')).toContainText('Not quite')
  await lessons.getByRole('button', { name: 'Spend time away from bright lights' }).click()
  await expect(lessons).toContainText('1 of 3 short lessons completed')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Learn the sky' })).toContainText('1 of 3 short lessons completed')
})

test('personalized trip step opens the existing location-aware planner', async ({ page }) => {
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    await db.purposeChips.put({ userId: 'e2e-user', choices: ['Planning sessions with my telescope'], savedAt: new Date().toISOString() })
  })
  await navigatePrimary(page, 'Skills tree')
  await expect(page.getByRole('heading', { name: 'Plan a viewing trip', exact: true })).toBeVisible()
  const planner = page.getByRole('region', { name: 'Dark-sky trip suggestions' })
  await expect(planner).toBeVisible()
  await expect(planner).toContainText('than London')
  await expect(planner.getByRole('button', { name: 'Unlock with Sky Pass' })).toBeVisible()
})

test('lesson completion and equipment preference hydrate on a second device', async ({ page, browser }) => {
  const records: Array<Record<string, unknown>> = []
  async function stateRoute(route: import('@playwright/test').Route) {
    const method = route.request().method()
    if (method === 'POST') { const row = { ...route.request().postDataJSON(), id: `state${records.length}` }; records.push(row); await route.fulfill({ json: row }); return }
    if (method === 'PATCH') { const id = new URL(route.request().url()).pathname.split('/').pop(); const row = records.find(item => item.id === id)!; Object.assign(row, route.request().postDataJSON()); await route.fulfill({ json: row }); return }
    await route.fulfill({ json: { page: 1, perPage: 500, totalItems: records.length, totalPages: 1, items: records } })
  }
  await page.route('**/api/collections/atlas_workspace_state/records**', stateRoute)
  await page.reload()
  await page.getByRole('button', { name: 'Small scope', exact: true }).click()
  await expect.poll(() => records.some(row => row.key === 'preference:equipment' && row.value === 'small')).toBe(true)
  await navigatePrimary(page, 'Skills tree')
  await page.getByText('Let your eyes adjust', { exact: true }).click()
  await page.getByRole('button', { name: 'Spend time away from bright lights' }).click()
  await expect.poll(() => records.some(row => row.key === 'lesson:dark-adaptation' && row.value === true)).toBe(true)
  const device = await browser.newContext()
  const other = await device.newPage()
  await seedSignedInUser(other)
  await other.route('**/api/**', route => route.abort())
  await other.route('**/api/collections/atlas_workspace_state/records**', stateRoute)
  await other.goto(new URL('/app/skills', page.url()).href)
  await expect(other.getByRole('region', { name: 'Learn the sky' })).toContainText('1 of 3 short lessons completed')
  await navigatePrimary(other, 'Feed')
  await expect(other.getByRole('button', { name: 'Small scope', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await device.close()
})

test('offline journal entries are retained in the retry queue', async ({ page, context }) => {
  await navigatePrimary(page, 'Journal')
  await page.getByRole('button', { name: 'Add entry' }).click()
  await page.getByRole('dialog').getByLabel('What did you observe?').fill('Offline Venus')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Save entry', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Offline Venus' })).toBeVisible()
  const queued = await page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return db.syncQueue.where('collection').equals('atlas_observations').count() })
  expect(queued).toBeGreaterThan(0)
  await context.setOffline(false)
})

test('saved target additions and removals reconcile across devices', async ({ page, browser }) => {
  let tags: Array<Record<string, unknown>> = []
  async function tagRoute(route: import('@playwright/test').Route) {
    const method = route.request().method()
    if (method === 'POST') { const row = { ...route.request().postDataJSON(), id: 'remote-tag' }; tags.push(row); await route.fulfill({ json: row }); return }
    if (method === 'DELETE') { tags = []; await route.fulfill({ status: 204 }); return }
    await route.fulfill({ json: { page: 1, perPage: 500, totalItems: tags.length, totalPages: 1, items: tags } })
  }
  await page.route('**/api/collections/atlas_tagged_events/records**', tagRoute)
  await page.locator('#feed-more > summary').click()
  await page.getByRole('button', { name: 'Add An evening of shooting stars to calendar' }).click()
  await expect.poll(() => tags.length).toBe(1)
  const context = await browser.newContext()
  const second = await context.newPage()
  await seedSignedInUser(second)
  await second.route('**/api/**', route => route.abort())
  await second.route('**/api/collections/atlas_tagged_events/records**', tagRoute)
  await second.goto(new URL('/app/hub', page.url()).href)
  await expect.poll(async () => second.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return db.taggedEvents.where('userId').equals('e2e-user').count() })).toBe(1)
  await page.getByRole('button', { name: 'Remove An evening of shooting stars from calendar' }).click()
  await expect.poll(() => tags.length).toBe(0)
  await second.reload()
  await expect.poll(async () => second.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return db.taggedEvents.where('userId').equals('e2e-user').count() })).toBe(0)
  await context.close()
})

test('worldwide city search selects a town outside the built-in city list', async ({ page }) => {
  await page.route('**/geocoding-api.open-meteo.com/v1/search**', route => route.fulfill({ json: { results: [{ name: 'Kärdla', latitude: 58.998, longitude: 22.75, admin1: 'Hiiu', country: 'Estonia', timezone: 'Europe/Tallinn' }] } }))
  await page.locator('.document-tools').getByRole('button').click()
  const dialog = page.getByRole('dialog', { name: 'Your location' })
  await dialog.getByRole('searchbox', { name: 'Search worldwide' }).fill('Kärdla')
  await dialog.getByRole('button', { name: /Kärdla.*Estonia/ }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('.document-tools')).toContainText('Kärdla')
  await page.reload()
  await expect(page.locator('.document-tools')).toContainText('Kärdla')
})

test('mobile city search keeps focus steady through async results and can be reopened', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/geocoding-api.open-meteo.com/v1/search**', route => route.fulfill({ json: { results: Array.from({ length: 20 }, (_, index) => ({ id: index + 1, name: `Northstar ${index + 1}`, latitude: 58 + index / 100, longitude: 22 + index / 100, admin1: 'Harju', country: 'Estonia', timezone: 'Europe/Tallinn' })) } }))
  const locationButton = page.locator('.document-tools').getByRole('button')
  await locationButton.click()
  const dialog = page.getByRole('dialog', { name: 'Your location' })
  const input = dialog.getByRole('searchbox', { name: 'Search worldwide' })
  await input.focus()
  const before = await input.boundingBox()
  await input.fill('Northstar')
  await expect(dialog.getByRole('button', { name: /^Northstar 1,.*Estonia$/ })).toBeVisible()
  await expect.poll(() => input.evaluate(element => element === document.activeElement)).toBe(true)
  const after = await input.boundingBox()
  expect(before && after && Math.abs(before.y - after.y)).toBeLessThan(24)
  const list = dialog.locator('.city-list')
  await list.evaluate(element => { element.scrollTop = element.scrollHeight })
  expect(await list.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await dialog.getByRole('button', { name: /^Northstar 20,.*Estonia$/ }).click()
  await expect(dialog).not.toBeVisible()
  await expect(locationButton).toContainText('Northstar 20')
  await locationButton.click()
  await expect(page.getByRole('dialog', { name: 'Your location' }).getByRole('searchbox', { name: 'Search worldwide' })).toBeVisible()
})

test('browser geolocation updates the observing location', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 58.998, longitude: 22.75 })
  await page.route('**/api.bigdatacloud.net/data/reverse-geocode-client**', route => route.fulfill({ json: { city: 'Kärdla' } }))
  await page.locator('.document-tools').getByRole('button').click()
  await page.getByRole('button', { name: 'Use browser location' }).click()
  await expect(page.getByRole('dialog', { name: 'Your location' })).not.toBeVisible()
  await expect(page.locator('.document-tools')).toContainText('Kärdla')
  const place = await page.evaluate(() => JSON.parse(localStorage.getItem('atlas-manual-location')!))
  expect(place.lat).toBe(58.998)
  expect(place.lon).toBe(22.75)
  expect(place.timeZone).toBe('Europe/Tallinn')
})

test('denied browser location keeps the current location and permits city search', async ({ page }) => {
  const previous = await page.locator('.document-tools').getByRole('button').innerText()
  await page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (_success: unknown, error: (value: { code: number }) => void) => error({ code: 1 }) } }))
  await page.locator('.document-tools').getByRole('button').click()
  await page.getByRole('button', { name: 'Use browser location' }).click()
  await expect(page.getByRole('alert')).toContainText('Location access was denied')
  await expect(page.getByRole('searchbox', { name: 'Search worldwide' })).toBeEnabled()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.document-tools').getByRole('button')).toHaveText(previous)
})
