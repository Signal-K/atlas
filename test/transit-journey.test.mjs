import assert from 'node:assert/strict'
import test from 'node:test'
import { mapGoogleRoutesResponse, onRequestGet, parseLatLng } from '../functions/trips/journey.ts'

const request = (query) => new Request(`https://atlas.test/trips/journey?${query}`)

test('coordinates are validated before anything is sent upstream', () => {
  assert.deepEqual(parseLatLng('59.437,24.7536'), { latitude: 59.437, longitude: 24.7536 })
  assert.equal(parseLatLng('59.437'), null)
  assert.equal(parseLatLng('north,24'), null)
  assert.equal(parseLatLng('91,0'), null)
  assert.equal(parseLatLng(null), null)
})

test('a Google route becomes duration, transfers and distance', () => {
  const mapped = mapGoogleRoutesResponse({
    routes: [{
      duration: '5400s',
      distanceMeters: 48_000,
      legs: [{ steps: [{ travelMode: 'WALK' }, { travelMode: 'TRANSIT' }, { travelMode: 'TRANSIT' }] }],
    }],
  })
  assert.deepEqual(mapped, { ok: true, provider: 'google-routes', minutes: 90, transfers: 1, distanceKm: 48 })
})

test('a missing or malformed route is a value, not a crash', () => {
  assert.deepEqual(mapGoogleRoutesResponse({}), { ok: false, reason: 'no_route' })
  assert.deepEqual(mapGoogleRoutesResponse({ routes: [{}] }), { ok: false, reason: 'bad_upstream' })
  assert.deepEqual(mapGoogleRoutesResponse(null), { ok: false, reason: 'no_route' })
})

test('the status probe reports whether a provider key is set', async () => {
  const unconfigured = await onRequestGet({ request: request('status=1'), env: {} })
  assert.equal(unconfigured.status, 200)
  assert.deepEqual(await unconfigured.json(), { configured: false })

  const configured = await onRequestGet({
    request: request('status=1'), env: { GOOGLE_ROUTES_KEY: 'test-key' },
  })
  assert.deepEqual(await configured.json(), { configured: true })
})

test('the status probe never calls the provider', async () => {
  let called = false
  const original = globalThis.fetch
  globalThis.fetch = async () => { called = true; return new Response('{}') }
  try {
    await onRequestGet({ request: request('status=1'), env: { GOOGLE_ROUTES_KEY: 'test-key' } })
    assert.equal(called, false)
  } finally {
    globalThis.fetch = original
  }
})

test('bad input is rejected without a provider key', async () => {
  const response = await onRequestGet({ request: request('from=59.4&to=24.7'), env: {} })
  assert.equal(response.status, 400)
})

test('an unconfigured deploy says so and sends nothing upstream', async () => {
  let called = false
  const original = globalThis.fetch
  globalThis.fetch = async () => { called = true; return new Response('{}') }
  try {
    const response = await onRequestGet({ request: request('from=59.437,24.7536&to=59.3,25.5'), env: {} })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: false, reason: 'not_configured' })
    assert.equal(called, false)
  } finally {
    globalThis.fetch = original
  }
})

test('the handler keeps the key server-side and maps a transit journey', async () => {
  const original = globalThis.fetch
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url, init }
    return new Response(JSON.stringify({
      routes: [{ duration: '5400s', distanceMeters: 48_000, legs: [{ steps: [{ travelMode: 'TRANSIT' }] }] }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const response = await onRequestGet({
      request: request('from=59.437,24.7536&to=59.3,25.5'),
      env: { GOOGLE_ROUTES_KEY: 'test-key' },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      ok: true, provider: 'google-routes', minutes: 90, transfers: 0, distanceKm: 48,
    })
    assert.equal(seen.url, 'https://routes.googleapis.com/directions/v2:computeRoutes')
    assert.equal(seen.init.headers['X-Goog-Api-Key'], 'test-key')
    assert.match(seen.init.body, /"travelMode":"TRANSIT"/)
  } finally {
    globalThis.fetch = original
  }
})

test('an upstream failure keeps the app on its estimate', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response('nope', { status: 500 })
  try {
    const response = await onRequestGet({
      request: request('from=59.437,24.7536&to=59.3,25.5'),
      env: { GOOGLE_ROUTES_KEY: 'test-key' },
    })
    assert.equal(response.status, 502)
    assert.deepEqual(await response.json(), { ok: false, reason: 'upstream_error' })
  } finally {
    globalThis.fetch = original
  }
})
