import assert from 'node:assert/strict'
import test from 'node:test'
import { projectProgress } from '../src/lib/progress.ts'
import { selectActiveTrip } from '../src/lib/tripPlanSelection.ts'

const leg = (id, startDate, endDate) => ({
  id, cityKey: id, cityName: id, lat: 0, lon: 0, startDate, endDate,
})

const trip = (id, startDate, endDate, legs) => ({
  id, startDate, endDate, legs,
  equipment: [], equipmentKinds: [], interests: [], guides: {},
})

const lisbon = trip('trip-lisbon', '2026-02-10', '2026-02-12', [
  leg('lisbon-a', '2026-02-10', '2026-02-11'),
  leg('sintra', '2026-02-11', '2026-02-12'),
])
const tallinn = trip('trip-tallinn', '2026-03-01', '2026-03-03', [leg('tallinn-a', '2026-03-01', '2026-03-03')])
const old = trip('trip-old', '2025-11-01', '2025-11-02', [leg('old-a', '2025-11-01', '2025-11-02')])

test('the trip covering the date wins over the next or the latest one', () => {
  const trips = [old, lisbon, tallinn]
  assert.equal(selectActiveTrip(trips, '2026-02-11')?.id, 'trip-lisbon')
  assert.equal(selectActiveTrip(trips, '2025-11-01')?.id, 'trip-old')
})

test('a date between trips falls to the next trip to start', () => {
  const trips = [old, lisbon, tallinn]
  assert.equal(selectActiveTrip(trips, '2026-01-05')?.id, 'trip-lisbon')
  assert.equal(selectActiveTrip(trips, '2026-02-20')?.id, 'trip-tallinn')
})

test('a date after every trip falls to the most recent trip', () => {
  assert.equal(selectActiveTrip([old, lisbon, tallinn], '2026-06-01')?.id, 'trip-tallinn')
})

test('trip boundaries count as inside the trip', () => {
  const trips = [old, lisbon, tallinn]
  assert.equal(selectActiveTrip(trips, '2026-02-10')?.id, 'trip-lisbon')
  assert.equal(selectActiveTrip(trips, '2026-02-12')?.id, 'trip-lisbon')
})

test('no trips and unsorted trips are both safe', () => {
  assert.equal(selectActiveTrip([], '2026-01-01'), null)
  assert.equal(selectActiveTrip([tallinn, old, lisbon], '2026-03-02')?.id, 'trip-tallinn')
})

test('several trips pay the first-trip award once and every extra leg once', () => {
  const { awards, skills, milestones } = projectProgress({
    observations: [],
    tripPlans: [tallinn, lisbon, old],
  })
  const firstTrip = awards.filter((award) => award.action === 'trip_planned')
  assert.equal(firstTrip.length, 1)
  // The earliest trip carries the award, so adding a later trip cannot farm it.
  assert.equal(firstTrip[0].sourceId, 'trip-old')

  const legs = awards.filter((award) => award.action === 'trip_leg').map((award) => award.sourceId)
  assert.deepEqual(legs.sort(), ['sintra'])

  const planning = awards.filter((award) => award.skill === 'planning')
  assert.equal(planning.reduce((sum, award) => sum + award.points, 0), 25)
  assert.equal(skills.planning, 25)
  assert.equal(milestones.find((milestone) => milestone.id === 'first-trip')?.achieved, true)
})

test('one trip passed the old way still earns its award and extra legs', () => {
  const { awards } = projectProgress({ observations: [], tripPlan: lisbon })
  assert.deepEqual(
    awards.map((award) => [award.action, award.sourceId, award.points]),
    [['trip_planned', 'trip-lisbon', 20], ['trip_leg', 'sintra', 5]],
  )
})

test('no trip means no planning points and no first-trip milestone', () => {
  const { awards, milestones } = projectProgress({ observations: [] })
  assert.equal(awards.some((award) => award.skill === 'planning'), false)
  assert.equal(milestones.find((milestone) => milestone.id === 'first-trip')?.achieved, false)
})
