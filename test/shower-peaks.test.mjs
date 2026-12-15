import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchEvents } from '../src/lib/eventSources/meteor-showers.mjs'
import { meteorPeakForYear, SHOWER_PEAKS } from '../src/lib/eventSources/showerPeaks.mjs'
import { meteorPeakInstant } from '../src/lib/eventTiming.mjs'
import { upsertCanonical } from '../scripts/seed-curated-window.mjs'

const PEAKS_2026 = {
  quadrantids: '2026-01-03',
  lyrids: '2026-04-22',
  eta_aquariids: '2026-05-06',
  perseids: '2026-08-13',
  orionids: '2026-10-21',
  southern_taurids: '2026-11-05',
  northern_taurids: '2026-11-12',
  leonids: '2026-11-17',
  geminids: '2026-12-14',
  ursids: '2026-12-22',
}

test('IMO longitudes resolve to the expected 2026 peak dates with precession applied', () => {
  assert.deepEqual(Object.keys(SHOWER_PEAKS).sort(), Object.keys(PEAKS_2026).sort())
  for (const [target, expectedDate] of Object.entries(PEAKS_2026)) {
    assert.equal(meteorPeakForYear(target, 2026).toISOString().slice(0, 10), expectedDate, target)
  }
  assert.equal(meteorPeakForYear('leonids', 2026).toISOString(), '2026-11-17T23:31:13.923Z')
})

test('generator and client share the same computed peak and broad viewing window', async () => {
  const now = new Date('2026-11-01T00:00:00.000Z')
  const events = await fetchEvents({ now, windowDays: 60 })
  for (const target of ['southern_taurids', 'northern_taurids', 'leonids', 'geminids', 'ursids']) {
    const event = events.find((candidate) => candidate.target === target)
    assert.ok(event, `expected ${target} in the generated catalogue`)
    const peak = meteorPeakForYear(target, 2026)
    assert.equal(new Date(event.starts_at).getTime(), peak.getTime() - 42 * 3_600_000)
    assert.equal(new Date(event.ends_at).getTime(), peak.getTime() + 42 * 3_600_000)
    assert.equal(meteorPeakInstant(event.starts_at, target).getTime(), peak.getTime())
    assert.match(event.content, /Peak near .+ UTC\./)
    assert.doesNotMatch(event.content, /Peak near \d{4}-\d{2}-\d{2}/)
  }
})

test('legacy fixed-date rows display the computed shower peak without waiting for ingest', () => {
  // This is the old fixed date row used before the peak solver was introduced.
  assert.equal(
    meteorPeakInstant('2026-11-16T10:00:00.000Z', 'leonids').toISOString(),
    '2026-11-17T23:31:13.923Z',
  )
})

test('ingest updates the nearest same kind and target row across a UTC date shift', async () => {
  const event = {
    kind: 'meteor_shower',
    target: 'leonids',
    starts_at: '2026-11-16T05:31:13.923Z',
    ends_at: '2026-11-19T17:31:13.923Z',
  }
  const records = [
    { id: 'legacy', starts_at: '2026-11-16T10:00:00.000Z' },
    { id: 'closest', starts_at: '2026-11-16T06:00:00.000Z' },
    { id: 'outside', starts_at: '2026-11-18T06:00:00.000Z' },
  ]
  const updates = []
  const deletes = []
  let created = 0
  const pb = {
    collection() {
      return {
        async getFullList() { return records },
        async create() { created += 1 },
        async update(id, value) { updates.push({ id, value }) },
        async delete(id) { deletes.push(id) },
      }
    },
  }

  const result = await upsertCanonical(pb, event)
  assert.equal(result.action, 'updated')
  assert.equal(result.duplicatesRemoved, 1)
  assert.equal(updates[0].id, 'closest')
  assert.deepEqual(deletes, ['legacy'])
  assert.equal(created, 0)
})
