import assert from 'node:assert/strict'
import test from 'node:test'
import { buildEventGuide } from '../src/lib/eventGuide.ts'
import { meteorBestViewingInstant } from '../src/lib/eventTiming.mjs'

const tallinn = { name: 'Tallinn', lat: 59.437, lon: 24.7536, timeZone: 'Europe/Tallinn' }
const sydney = { name: 'Sydney', lat: -33.87, lon: 151.21, timeZone: 'Australia/Sydney' }

function event(overrides) {
  return {
    id: 'guide-test',
    kind: 'meteor_shower',
    target: 'orionids',
    title: 'Orionids Meteor Shower',
    description: 'Test event.',
    startsAt: '2026-10-19T00:00:00Z',
    endsAt: '2026-11-08T23:59:59Z',
    updatedAt: '2026-10-01T00:00:00Z',
    ...overrides,
  }
}

test('meteor guide uses computed timing, not a hard-coded Orionids date', () => {
  const steps = buildEventGuide(event({ target: 'geminids', startsAt: '2026-12-04T00:00:00Z', endsAt: '2026-12-20T23:59:59Z' }), tallinn)
  assert.ok(steps && steps.length >= 4)
  const labels = steps.map(step => step.label)
  assert.ok(labels.includes('Where to look'))
  assert.ok(labels.some(label => label.startsWith('Best viewing time from Tallinn')))
  const text = steps.map(step => step.detail).join(' ')
  assert.doesNotMatch(text, /21–22 October|19 October|Orionids/)
  assert.match(text, /Gemini/)
  assert.match(text, /20–30 minutes|20-30 minutes/)
})

test('meteor guide names the radiant constellation for both event and catalogue ids', () => {
  const eventTarget = buildEventGuide(event({ target: 'eta_aquariids' }), sydney)
  const catalogueTarget = buildEventGuide(event({ target: 'eta-aquariids-2027' }), sydney)
  assert.match(eventTarget?.find(step => step.label === 'Where to look')?.detail ?? '', /Aquarius/)
  assert.match(catalogueTarget?.find(step => step.label === 'Where to look')?.detail ?? '', /Aquarius/)
})

test('Quadrantids 2027 guide uses the January 2027 peak, not the December start year', () => {
  const london = { name: 'London', lat: 51.5, lon: -0.12, timeZone: 'Europe/London' }
  const quadrantids = event({ target: 'quadrantids', startsAt: '2026-12-28T00:00:00Z', endsAt: '2027-01-12T23:59:59Z' })
  const steps = buildEventGuide(quadrantids, london)
  const first = steps.find(step => step.label.startsWith('Best viewing time'))
  const best = meteorBestViewingInstant(quadrantids.startsAt, london.timeZone, { lat: london.lat, lon: london.lon }, quadrantids.target)
  assert.match(first.detail, /Mon, Jan 4, 2027 at /)
  assert.ok(first.detail.startsWith('Mon, Jan 4, 2027 at '), first.detail)
  assert.doesNotMatch(first.detail, /2:00 AM/)
  const expectedHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: london.timeZone, hour: '2-digit', hourCycle: 'h23' }).format(best))
  assert.equal(expectedHour, 16, 'the moon-free London window is late afternoon on 4 January 2027')
})

test('lunar eclipse guide is safe-viewing focused and local-time based', () => {
  const steps = buildEventGuide(event({
    kind: 'eclipse',
    target: 'moon',
    title: 'Total lunar eclipse',
    startsAt: '2026-03-03T08:30:00Z',
    endsAt: '2026-03-03T13:30:00Z',
  }), tallinn)
  assert.ok(steps && steps.length >= 3)
  assert.match(steps.map(step => step.detail).join(' '), /safe to watch with the naked eye/i)
  assert.match(steps.map(step => step.detail).join(' '), /Tallinn/)
})

test('solar eclipse guide requires eye protection for a visible partial or total eclipse', () => {
  const steps = buildEventGuide(event({
    kind: 'eclipse',
    target: 'sun',
    title: 'Total solar eclipse',
    startsAt: '2026-08-12T17:46:00Z',
    endsAt: '2026-08-12T20:00:00Z',
  }), { name: 'Madrid', lat: 40.4168, lon: -3.7038, timeZone: 'Europe/Madrid' })
  assert.ok(steps && steps.length >= 2)
  const text = steps.map(step => step.detail).join(' ')
  assert.match(text, /eclipse glasses|solar filter/i)
  const hidden = buildEventGuide(event({
    kind: 'eclipse',
    target: 'sun',
    title: 'Total solar eclipse',
    startsAt: '2026-08-12T17:46:00Z',
    endsAt: '2026-08-12T20:00:00Z',
  }), sydney)
  assert.match(hidden?.[0]?.label ?? '', /Not visible from Sydney/)
})

test('comet guide gives binocular and dark-adaptation steps; unknown kinds get no guide', () => {
  const steps = buildEventGuide(event({ kind: 'comet', target: 'c/2026-test', title: 'Comet test' }), tallinn)
  assert.ok(steps && steps.length >= 3)
  assert.match(steps.map(step => step.detail).join(' '), /binoculars/i)
  assert.equal(buildEventGuide(event({ kind: 'moon_phase', target: 'moon' }), tallinn), null)
  assert.equal(buildEventGuide(event({ kind: 'night_sky_guide', target: 'sky' }), tallinn), null)
})
