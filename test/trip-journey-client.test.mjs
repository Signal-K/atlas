import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchTransitAvailability } from '../src/lib/tripJourney.ts'

async function withFetch(handler, run) {
  const original = globalThis.fetch
  globalThis.fetch = handler
  try {
    return await run()
  } finally {
    globalThis.fetch = original
  }
}

test('a configured deploy makes the public transport button available', async () => {
  let seen
  const available = await withFetch(
    async (url) => {
      seen = String(url)
      return new Response(JSON.stringify({ configured: true }), { status: 200 })
    },
    fetchTransitAvailability,
  )
  assert.equal(available, true)
  assert.equal(seen, '/trips/journey?status=1')
})

test('a deploy with no key hides the button', async () => {
  const available = await withFetch(
    async () => new Response(JSON.stringify({ configured: false }), { status: 200 }),
    fetchTransitAvailability,
  )
  assert.equal(available, false)
})

test('a missing function or an offline device hides the button', async () => {
  const missing = await withFetch(async () => new Response('Not found', { status: 404 }), fetchTransitAvailability)
  assert.equal(missing, false)
  const offline = await withFetch(async () => { throw new TypeError('Failed to fetch') }, fetchTransitAvailability)
  assert.equal(offline, false)
})

test('an unexpected body is treated as unavailable, not as a crash', async () => {
  const wrong = await withFetch(
    async () => new Response(JSON.stringify({ configured: 'yes' }), { status: 200 }),
    fetchTransitAvailability,
  )
  assert.equal(wrong, false)
})
