import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { test } from 'node:test'

const module = { exports: {} }
vm.runInNewContext(fs.readFileSync(new URL('../pocketbase/pb_hooks/atlas-newsletter.js', import.meta.url), 'utf8'), { module })
const { applyEmailChoice, eligiblePublication } = module.exports
const account = 'test-reader@example.test'
const contact = { statusCode: 200, json: { unsubscribed: false } }

function provider(...responses) {
  const calls = []
  return {
    calls,
    request: (...args) => { calls.push(args); assert.ok(responses.length, 'unexpected provider call'); return responses.shift() },
  }
}

test('opt-in adds only membership to the Atlas segment; repeated additions are idempotent', () => {
  const resend = provider(contact, { statusCode: 200 }, contact, { statusCode: 200 })
  assert.equal(applyEmailChoice(resend.request, account, true), 'synced')
  assert.equal(applyEmailChoice(resend.request, account, true), 'synced')
  assert.deepEqual(resend.calls.map(call => call[0]), ['GET', 'POST', 'GET', 'POST'])
  assert.ok(resend.calls.filter(call => call[0] === 'POST').every(call => call[1].endsWith('/segments/71aa0b67-715a-4829-95c5-425b68864b59') && call.length === 2))
})

test('global suppression blocks opting in and does not modify unrelated marketing settings', () => {
  const resend = provider({ statusCode: 200, json: { unsubscribed: true } })
  assert.equal(applyEmailChoice(resend.request, account, true), 'suppressed')
  assert.deepEqual(resend.calls.map(call => call[0]), ['GET'])
})

test('explicit opt-out is segment removal only; missing contact or membership is already off', () => {
  const otherSegment = provider(contact, { statusCode: 404 })
  assert.equal(applyEmailChoice(otherSegment.request, account, false), 'synced')
  assert.deepEqual(otherSegment.calls.map(call => call[0]), ['GET', 'DELETE'])
  assert.ok(otherSegment.calls[1][1].endsWith('/segments/71aa0b67-715a-4829-95c5-425b68864b59'))
  const notFound = provider({ statusCode: 404 })
  assert.equal(applyEmailChoice(notFound.request, account, false), 'synced')
  assert.deepEqual(notFound.calls.map(call => call[0]), ['GET'])
})

test('new verified opt-in creates a contact without setting a global unsubscribe field', () => {
  const resend = provider({ statusCode: 404 }, { statusCode: 201 }, contact, { statusCode: 200 })
  assert.equal(applyEmailChoice(resend.request, account, true), 'synced')
  assert.equal(resend.calls[1][1], '/contacts')
  assert.equal(JSON.stringify(resend.calls[1][2]), JSON.stringify({ email: account }))
  const failure = provider(contact, { statusCode: 503 })
  assert.equal(applyEmailChoice(failure.request, account, true), 'error')
})

test('archive publication cannot notify old, unlisted, or future issue slugs', () => {
  const archive = { version: 1, issues: ['2026-12-11','2026-12-18','2026-12-25'].map(slug => ({ slug, published: slug, title: 'Issue', sections: [{}] })) }
  assert.equal(eligiblePublication(archive, '2026-12-11', '2026-12-11'), null)
  assert.equal(eligiblePublication(archive, '2026-12-25', '2026-12-18'), null)
  assert.equal(eligiblePublication(archive, '2026-12-18', '2026-12-19'), null)
  assert.equal(eligiblePublication(archive, '2026-12-19', '2026-12-19'), null)
  assert.equal(eligiblePublication(archive, '2026-12-18', '2026-12-18').slug, '2026-12-18')
})
