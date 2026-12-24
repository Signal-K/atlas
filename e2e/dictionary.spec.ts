import { expect, test } from '@playwright/test'

test('Dictionary saves a real object to both feeds and remembers removal', async ({ page }) => {
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  await page.goto('/app/hub')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name: 'Dictionary', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sky Dictionary' })).toBeVisible()
  await expect(page.getByText('1,748 of 1,748 objects')).toBeVisible()
  await expect(page.getByLabel('Viewing time')).toBeDisabled()
  await page.getByRole('searchbox', { name: 'Search the Sky Dictionary' }).fill('Andromeda')
  await expect(page.getByRole('button', { name: /Andromeda Galaxy/ })).toBeVisible()
  await page.getByLabel('Object type').selectOption('Galaxy')
  await page.getByRole('searchbox', { name: 'Search the Sky Dictionary' }).fill('Messier 31')
  const target = page.getByRole('button', { name: /Andromeda Galaxy/ })
  await expect(target).toBeVisible()
  await target.click()
  const object = page.getByRole('dialog', { name: 'Andromeda Galaxy' })
  await expect(object.getByText('Minimum equipment')).toBeVisible()
  await expect(object.getByText(/Next viewing opportunity/)).toBeVisible()
  await expect(object.getByText('Choose an observing location to find when this target is visible.')).toBeVisible()
  await expect(object.getByText(/No suitable night-time position/)).toHaveCount(0)
  await object.getByRole('button', { name: 'Add to Feed' }).click()
  await expect(object.getByRole('button', { name: 'Remove from Feed' })).toBeVisible()
  await object.getByRole('button', { name: 'Close' }).click()

  await page.goto('/app/hub')
  const regular = page.getByRole('region', { name: 'Saved targets', exact: true })
  await expect(regular.getByRole('button', { name: /Andromeda Galaxy/ })).toBeVisible()
  await page.locator('#feed-more > summary').click()
  const extended = page.getByRole('region', { name: 'Saved targets in extended feed' })
  await expect(extended.getByRole('button', { name: /Andromeda Galaxy/ })).toBeVisible()
  await extended.getByRole('button', { name: /Andromeda Galaxy/ }).click()
  await object.getByRole('button', { name: 'Remove from Feed' }).click()
  await object.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(regular).toHaveCount(0)
})

test('saved Dictionary targets are shared by two signed-in browser contexts', async ({ browser, baseURL }) => {
  const user = 'testaccount0001'
  const token = ['e30', Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.')
  const shared = new Map<string, Record<string, unknown>>()
  let serial = 0
  const one = await browser.newContext()
  const two = await browser.newContext()
  try {
    for (const context of [one, two]) {
      await context.addInitScript(({ account, authToken }) => {
        localStorage.setItem('pocketbase_auth', JSON.stringify({
          token: authToken,
          record: { id: account, email: 'atlas-sync@example.invalid', onboarded: true, onboarding_version: 999 },
        }))
      }, { account: user, authToken: token })
      await context.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (url.port !== '8094') {
          return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort()
        }
        const headers = {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'authorization,content-type,accept',
          'access-control-allow-methods': '*',
        }
        const send = (json: unknown, status = 200) => route.fulfill({ json, status, headers })
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
        if (url.pathname.includes('/atlas_workspace_state/records')) {
          if (route.request().headers().authorization !== token) return send({}, 403)
          if (route.request().method() === 'POST') {
            const row = route.request().postDataJSON()
            if (row.user !== user || shared.has(row.key)) return send({}, 400)
            const record = { ...row, id: 'testrecord' + ++serial }
            shared.set(row.key, record)
            return send(record)
          }
          const filter = url.searchParams.get('filter') ?? ''
          const items = filter.includes('!~') ? [] : [...shared.values()]
          return send({ page: 1, perPage: 100, totalItems: items.length, totalPages: 1, items })
        }
        if (url.pathname.endsWith('/auth-refresh')) return send({ token, record: { id: user, email: 'atlas-sync@example.invalid', onboarded: true, onboarding_version: 999 } })
        return send({ page: 1, perPage: 100, totalItems: 0, totalPages: 0, items: [] })
      })
    }

    const a = await one.newPage()
    const b = await two.newPage()
    await a.goto(baseURL + '/app/dictionary')
    await a.getByRole('searchbox', { name: 'Search the Sky Dictionary' }).fill('Messier 31')
    await a.getByRole('button', { name: /Andromeda Galaxy/ }).click()
    await a.getByRole('button', { name: 'Add to Feed' }).click()
    await expect.poll(() => [...shared.values()].filter(row => row.value === true).length).toBe(1)

    await b.goto(baseURL + '/app/hub')
    const saved = b.getByRole('region', { name: 'Saved targets', exact: true })
    await saved.getByRole('button', { name: /Andromeda Galaxy/ }).click()
    await b.getByRole('button', { name: 'Remove from Feed' }).click()
    await expect.poll(() => [...shared.values()].filter(row => row.value === false).length).toBe(1)

    await a.goto(baseURL + '/app/hub')
    await expect(a.getByRole('heading', { name: 'Saved targets', exact: true })).toHaveCount(0)
    await a.goto(baseURL + '/app/dictionary')
    await a.getByRole('searchbox', { name: 'Search the Sky Dictionary' }).fill('Messier 31')
    await a.getByRole('button', { name: /Andromeda Galaxy/ }).click()
    await expect(a.getByRole('button', { name: 'Add to Feed' })).toBeVisible()
  } finally {
    await Promise.all([one.close(), two.close()])
  }
})
