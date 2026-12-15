import assert from 'node:assert/strict'
import test from 'node:test'
import { dateKeyInZone, effectiveFeedDate, feedDayInfo, groupFeedEvents } from '../src/lib/feedNewsletter.ts'

const NOW = new Date('2026-12-15T12:00:00.000Z')
const event = (id, startsAt, endsAt, extra = {}) => ({ id, kind: 'moon_phase', target: 'moon', title: id, description: '', startsAt, endsAt, ...extra })

test('feed day info marks Today, Tomorrow and other dates with a full label', () => {
  const today = feedDayInfo('2026-12-15', 'Europe/Tallinn', NOW)
  assert.equal(today.relative, 'Today')
  assert.equal(today.label, 'Tuesday, 15 December')
  assert.equal(today.weekday, 'Tue')
  assert.equal(today.dayNumber, '15')
  assert.equal(today.monthShort, 'Dec')
  assert.equal(today.monthYear, 'Dec 2026')

  const tomorrow = feedDayInfo('2026-12-16', 'Europe/Tallinn', NOW)
  assert.equal(tomorrow.relative, 'Tomorrow')

  const later = feedDayInfo('2027-01-03', 'Europe/Tallinn', NOW)
  assert.equal(later.relative, null)
  assert.equal(later.label, 'Sunday, 3 January')
  assert.equal(later.monthYear, 'Jan 2027')
})

test('events group into local calendar days, with ongoing multi-day events under today', () => {
  const ended = event('ended', '2026-12-14T10:00:00Z', '2026-12-14T12:00:00Z')
  const ongoing = event('ongoing', '2026-12-14T10:00:00Z', '2026-12-17T10:00:00Z')
  const laterToday = event('later-today', '2026-12-15T16:00:00Z', '2026-12-15T18:00:00Z')
  const tomorrow = event('tomorrow', '2026-12-16T10:00:00Z', '2026-12-16T12:00:00Z')
  const later = event('later', '2026-12-18T10:00:00Z', '2026-12-18T12:00:00Z')

  const days = groupFeedEvents([later, ended, tomorrow, laterToday, ongoing], 'Europe/Tallinn', NOW)
  assert.deepEqual(days.map(day => day.key), ['2026-12-15', '2026-12-16', '2026-12-18'])
  assert.equal(days[0].relative, 'Today')
  assert.equal(days[1].relative, 'Tomorrow')
  assert.deepEqual(days[0].events.map(item => item.id), ['ongoing', 'later-today'], 'ongoing events come first, then by start time')
  assert.equal(effectiveFeedDate(ended, NOW), null)
})

test('day boundaries follow the viewer time zone, not UTC', () => {
  const lateUtc = event('late-utc', '2026-12-16T23:30:00Z', '2026-12-17T00:30:00Z')
  const tallinn = groupFeedEvents([lateUtc], 'Europe/Tallinn', NOW)
  const utc = groupFeedEvents([lateUtc], 'UTC', NOW)
  assert.equal(tallinn.length, 1)
  assert.equal(tallinn[0].key, '2026-12-17')
  assert.equal(tallinn[0].dayNumber, '17')
  assert.equal(tallinn[0].relative, null)
  assert.equal(utc[0].key, '2026-12-16')
  assert.equal(utc[0].relative, 'Tomorrow')
  assert.equal(dateKeyInZone(new Date('2026-12-15T23:30:00Z'), 'Europe/Tallinn'), '2026-12-16')
  assert.equal(dateKeyInZone(new Date('2026-12-15T23:30:00Z'), 'America/Los_Angeles'), '2026-12-15')
})

test('grouping can exclude ids and kinds and skips invalid dates', () => {
  const rows = [
    event('keep', '2026-12-15T16:00:00Z', '2026-12-15T18:00:00Z', { kind: 'meteor_shower' }),
    event('skip-id', '2026-12-15T16:00:00Z', '2026-12-15T18:00:00Z'),
    event('skip-kind', '2026-12-15T16:00:00Z', '2026-12-15T18:00:00Z', { kind: 'aurora' }),
    event('bad-date', 'not-a-date', '2026-12-15T18:00:00Z'),
  ]
  const days = groupFeedEvents(rows, 'Europe/Tallinn', NOW, { excludeIds: new Set(['skip-id']), excludeKinds: new Set(['aurora']) })
  assert.equal(days.length, 1)
  assert.deepEqual(days[0].events.map(item => item.id), ['keep'])
})
