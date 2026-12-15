import assert from 'node:assert/strict'
import test from 'node:test'
import { buildWorldwideFlagships, isFlagshipKind, isGeneratedWorldwideEventId } from '../src/lib/worldwideFlagships.mjs'

const NOW = new Date('2026-12-15T12:00:00.000Z')

test('worldwide flagships cover the next year of eclipses and meteor showers without a location', async () => {
  const { flagships, other } = await buildWorldwideFlagships({ now: NOW })

  assert.ok(flagships.length >= 6, `expected a year of flagship events, got ${flagships.length}`)
  assert.ok(flagships.every(event => isFlagshipKind(event.kind)))
  assert.ok(flagships.every(event => event.latitude === undefined && event.longitude === undefined), 'worldwide events never carry a city coordinate')
  assert.ok(flagships.every(event => Date.parse(event.endsAt) >= NOW.getTime()), 'no ended flagship events')
  assert.deepEqual(flagships.map(event => event.startsAt), [...flagships.map(event => event.startsAt)].sort())

  const january = flagships.find(event => event.kind === 'meteor_shower' && event.title === 'Quadrantids Meteor Shower' && event.startsAt.startsWith('2027-01-0'))
  assert.ok(january, 'the 2027 Quadrantids are listed after the 2026 showers')
  const solar = flagships.find(event => event.kind === 'eclipse' && event.target === 'sun' && event.startsAt.startsWith('2027-'))
  assert.ok(solar, 'a 2027 solar eclipse is listed')

  assert.ok(other.length >= 4, `expected moon phases and conjunctions, got ${other.length}`)
  assert.ok(other.some(event => event.kind === 'moon_phase'))
  assert.ok(other.some(event => event.kind === 'conjunction' || event.kind === 'planet_event'))
  assert.ok(other.every(event => Date.parse(event.startsAt) <= NOW.getTime() + 61 * 86_400_000))
  assert.ok(other.every(event => Date.parse(event.endsAt) >= NOW.getTime()), 'no ended upcoming events')
})

test('catalogue rows win over a computed copy of the same occurrence', async () => {
  const catalogue = [{
    id: 'catalogue-geminids',
    kind: 'meteor_shower',
    target: 'geminids',
    title: 'Geminids Meteor Shower',
    description: 'Curated copy.',
    startsAt: '2026-12-12T19:26:50.910Z',
    endsAt: '2026-12-16T07:26:50.910Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'catalogue-full-moon',
    kind: 'moon_phase',
    target: 'moon',
    title: 'Full Moon',
    description: 'Curated full moon.',
    startsAt: '2026-12-24T01:28:45.040Z',
    endsAt: '2026-12-27T01:28:45.040Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
  }]
  const { flagships, other } = await buildWorldwideFlagships({ now: NOW, catalogue })

  const geminids = flagships.filter(event => event.target === 'geminids' && event.kind === 'meteor_shower' && event.startsAt.startsWith('2026-12-12'))
  assert.equal(geminids.length, 1)
  assert.equal(geminids[0].id, 'catalogue-geminids')
  assert.equal(geminids[0].description, 'Curated copy.')

  const fullMoons = other.filter(event => event.kind === 'moon_phase' && event.title === 'Full Moon' && event.startsAt.startsWith('2026-12-24'))
  assert.equal(fullMoons.length, 1)
  assert.equal(fullMoons[0].id, 'catalogue-full-moon')
})

test('computed events get stable generated ids that stay out of the saved calendar', async () => {
  const { flagships } = await buildWorldwideFlagships({ now: NOW })
  const generated = flagships.find(event => event.id.startsWith('worldwide-'))
  assert.ok(generated)
  assert.equal(isGeneratedWorldwideEventId(generated.id), true)
  assert.equal(isGeneratedWorldwideEventId('pocketbase-event-id'), false)
  const again = await buildWorldwideFlagships({ now: NOW })
  assert.deepEqual(again.flagships.map(event => event.id), flagships.map(event => event.id))
})
