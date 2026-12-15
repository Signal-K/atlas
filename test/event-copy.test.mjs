import assert from 'node:assert/strict'
import test from 'node:test'
import { formatEventCopy } from '../src/lib/eventCopy.ts'

test('event copy formats a raw UTC peak and removes the provenance URL', () => {
  const copy = 'Widely considered the best shower of the year. Peak near 2026-12-14 13:26 UTC.\n\nData source: International Meteor Organization shower calendar (https://www.imo.net/resources/calendar/).'
  const formatted = formatEventCopy(copy, 'UTC')
  assert.match(formatted, /Peak near .*2026.*UTC\./)
  assert.doesNotMatch(formatted, /2026-12-14 13:26/)
  assert.match(formatted, /Source: International Meteor Organization shower calendar\./)
  assert.doesNotMatch(formatted, /https:\/\//)
})

test('event copy leaves ordinary text unchanged', () => {
  assert.equal(formatEventCopy('Look for the Moon and Jupiter together.', 'UTC'), 'Look for the Moon and Jupiter together.')
})
