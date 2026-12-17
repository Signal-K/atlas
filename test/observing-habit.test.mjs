import assert from 'node:assert/strict'
import test from 'node:test'

import { habitWeekStart, summarizeObservingHabit } from '../src/lib/observingHabit.ts'

function entry(id, observedAt, extra = {}) {
  return { id, userId: 'user-1', observedAt, ...extra }
}

test('the habit week starts on Monday at local noon', () => {
  const start = habitWeekStart(new Date(2026, 11, 16, 21, 30))
  assert.equal(start.getDay(), 1)
  assert.equal(start.getDate(), 14)
  assert.equal(start.getHours(), 12)
})

test('two sightings on one night count as one night outside', () => {
  const now = new Date(2026, 11, 16, 21, 0)
  const summary = summarizeObservingHabit(
    [
      entry('a', new Date(2026, 11, 16, 19, 0).toISOString()),
      entry('b', new Date(2026, 11, 16, 22, 0).toISOString()),
    ],
    undefined,
    now,
  )
  assert.equal(summary.nightsThisWeek, 1)
  assert.equal(summary.totalNights, 1)
  assert.equal(summary.loggedToday, true)
  assert.equal(summary.goalMet, false)
  assert.equal(summary.days.filter((day) => day.done).length, 1)
})

test('a clouded-out attempt still counts as showing up', () => {
  const now = new Date(2026, 11, 16, 22, 0)
  const summary = summarizeObservingHabit(
    [entry('clouded', new Date(2026, 11, 16, 20, 0).toISOString(), { attemptRating: 'poor' })],
    undefined,
    now,
  )
  assert.equal(summary.nightsThisWeek, 1)
  assert.equal(summary.loggedToday, true)
})

test('two nights this week marks the weekly goal complete', () => {
  const now = new Date(2026, 11, 17, 21, 0)
  const summary = summarizeObservingHabit(
    [
      entry('mon', new Date(2026, 11, 14, 21, 0).toISOString()),
      entry('wed', new Date(2026, 11, 16, 21, 0).toISOString()),
    ],
    undefined,
    now,
  )
  assert.equal(summary.nightsThisWeek, 2)
  assert.equal(summary.goalMet, true)
  assert.equal(summary.headline, 'Weekly goal complete')
})

test('future nights stay unmarked and dates outside this week do not count', () => {
  const now = new Date(2026, 11, 16, 12, 0)
  const summary = summarizeObservingHabit(
    [entry('old', new Date(2026, 11, 9, 21, 0).toISOString())],
    undefined,
    now,
  )
  assert.equal(summary.nightsThisWeek, 0)
  assert.equal(summary.totalNights, 1)
  assert.equal(summary.days.filter((day) => day.isFuture).length, 4)
  assert.equal(summary.days.some((day) => day.done), false)
})

test('an active streak from last week is kept alive until this week is logged', () => {
  const now = new Date(2026, 11, 16, 12, 0)
  const summary = summarizeObservingHabit([], { userId: 'user-1', currentWeeks: 3, longestWeeks: 3, lastLoggedWeekStart: '2026-12-07' }, now)
  assert.equal(summary.activeStreakWeeks, 3)
  assert.match(summary.progressCopy, /keep your 3-week rhythm going/)
})

test('a missed week resets the displayed streak without shaming the user', () => {
  const now = new Date(2026, 11, 16, 12, 0)
  const summary = summarizeObservingHabit([], { userId: 'user-1', currentWeeks: 5, longestWeeks: 5, lastLoggedWeekStart: '2026-11-23' }, now)
  assert.equal(summary.activeStreakWeeks, 0)
  assert.equal(summary.headline, 'Start your sky habit')
  assert.match(summary.progressCopy, /Start with tonight/)
})

test('community host nights are not counted as personal observing nights', () => {
  const now = new Date(2026, 11, 16, 12, 0)
  const summary = summarizeObservingHabit(
    [entry('host', new Date(2026, 11, 16, 20, 0).toISOString(), { communityNightHost: 'London' })],
    undefined,
    now,
  )
  assert.equal(summary.totalNights, 0)
})
