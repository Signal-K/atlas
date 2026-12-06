import assert from 'node:assert/strict'
import test from 'node:test'
import { newsletterSignalProperties } from '../src/lib/newsletterSignals.ts'

test('newsletter signals map event kinds to Atlas editorial topics', () => {
  assert.deepEqual(newsletterSignalProperties('meteor_shower', 'opened', 'event-feed'), {
    topic_id: 'meteor-showers', signal: 'opened', surface: 'event-feed',
  })
  assert.deepEqual(newsletterSignalProperties('conjunction', 'saved', 'calendar'), {
    topic_id: 'planets', signal: 'saved', surface: 'calendar',
  })
})

test('newsletter signals omit titles, event ids, coordinates and email addresses', () => {
  const properties = newsletterSignalProperties('deep_sky', 'planner_selected', 'deep-sky-tonight')
  assert.deepEqual(Object.keys(properties).sort(), ['signal', 'surface', 'topic_id'])
  assert.equal(newsletterSignalProperties('unclassified_kind', 'opened', 'event-feed'), null)
})
