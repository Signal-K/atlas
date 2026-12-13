import assert from 'node:assert/strict'
import test from 'node:test'
import { landFlags } from '../src/lib/landCheck.ts'
import {
  planTripsFrom,
  planTripsOnLand,
  TRAVEL_MODES,
  travelModeFor,
  travelModeReachKm,
  tripOptionSaveInput,
} from '../src/lib/tripTransport.ts'

const tallinn = { lat: 59.437, lon: 24.7536 }

test('each transport mode has a reach, and they grow from cycling to car', () => {
  const cycle = travelModeReachKm('cycling')
  const transit = travelModeReachKm('transit')
  const car = travelModeReachKm('car')
  assert.ok(cycle > 0 && cycle < transit && transit < car)
  assert.equal(cycle, 30)
  assert.equal(TRAVEL_MODES.length, 3)
  assert.equal(travelModeFor('cycling').label, 'Cycling')
  assert.equal(travelModeFor('transit').label, 'Public transport')
  assert.equal(travelModeFor('car').label, 'Car')
})

test('cycling gives a city user estimated spots at different distances', () => {
  const cycling = planTripsFrom(tallinn.lat, tallinn.lon, 'cycling')
  assert.ok(cycling)
  assert.ok(cycling.options.length > 0, 'a city user must get a bike option')
  const distances = cycling.options.map((option) => Math.round(option.distanceKm))
  assert.equal(new Set(distances).size, distances.length, 'one option per distance band')
  for (const option of cycling.options) {
    assert.equal(option.mode, 'cycling')
    assert.equal(option.estimated, true)
    assert.ok(option.bortleGain > 0)
    assert.ok(option.distanceKm <= cycling.reachKm + 0.5)
    assert.ok(option.travelMinutes <= travelModeFor('cycling').maxMinutes)
    assert.match(option.site.name, /^Open countryside \d+ km /)
    assert.ok(Number.isFinite(option.distanceKm) && Number.isFinite(option.travelMinutes))
  }
})

test('a named reserve still wins over an estimated spot when it is in reach', () => {
  const driving = planTripsFrom(tallinn.lat, tallinn.lon, 'car')
  assert.ok(driving)
  assert.ok(driving.options.length > 0)
  assert.equal(driving.options[0].estimated, undefined)
  assert.equal(driving.options[0].site.name, 'Kõrvemaa Landscape Protection Area')
  assert.ok(driving.options.every((option) => option.travelMinutes <= travelModeFor('car').maxMinutes))
  assert.ok(driving.options.every((option, index) => index === 0 || option.distanceKm >= driving.options[index - 1].distanceKm))
})

test('a nearby named site is offered when it is inside the mode reach', () => {
  // About 12 km west of Grossmugl Star Park near Vienna.
  const nearVienna = { lat: 48.42, lon: 16.2 }
  const cycling = planTripsFrom(nearVienna.lat, nearVienna.lon, 'cycling')
  assert.ok(cycling)
  assert.ok(cycling.options.length > 0)
  assert.equal(cycling.options[0].site.name, 'Grossmugl Star Park')
  assert.equal(cycling.options[0].estimated, undefined)
  assert.ok(cycling.options[0].distanceKm <= cycling.reachKm)
})

test('options never claim a negative gain, and the origin is reported next to the destination', () => {
  const plan = planTripsFrom(tallinn.lat, tallinn.lon, 'car')
  assert.ok(plan)
  assert.ok(plan.origin.bortleClass >= 1 && plan.origin.bortleClass <= 9)
  assert.ok(plan.origin.skyQualityLabel.length > 0)
  for (const option of plan.options) {
    assert.ok(option.bortleGain >= 0)
    assert.equal(option.destinationBortle, plan.origin.bortleClass - option.bortleGain)
  }
})

test('a city 20 km from a known reserve is not treated as already dark', () => {
  // Regression: a 60 km site cap made Tallinn (Kõrvemaa is 44 km away) read as
  // Bortle 5, so no bike destination could ever be darker.
  const plan = planTripsFrom(tallinn.lat, tallinn.lon, 'cycling')
  assert.ok(plan)
  assert.ok(plan.origin.bortleClass >= 7)
})

test('open water reads as no land, and a missing reading fails the check', () => {
  assert.deepEqual(landFlags([37, 0, 11], 3), [true, false, true])
  assert.deepEqual(landFlags([-1, 4], 2), [true, true], 'land below sea level is still land')
  assert.equal(landFlags([12], 2), null)
  assert.equal(landFlags([Number.NaN], 1), null)
})

test('cycling never offers an estimated spot over water', async () => {
  const plan = await planTripsOnLand(tallinn.lat, tallinn.lon, 'cycling', 3, async (points) =>
    points.map((_, index) => index !== 0))
  assert.ok(plan)
  assert.equal(plan.options.length, 2)
  assert.equal(plan.skippedWater, 1)
  assert.ok(plan.options.every((option) => option.estimated))
})

test('cycling withholds estimated spots when the land check cannot run', async () => {
  const plan = await planTripsOnLand(tallinn.lat, tallinn.lon, 'cycling', 3, async () => null)
  assert.ok(plan)
  assert.deepEqual(plan.options, [])
  assert.equal(plan.landUnconfirmed, true)
  assert.equal(plan.skippedWater, 3)
})

test('named dark-sky places skip the land check', async () => {
  let called = false
  const plan = await planTripsOnLand(tallinn.lat, tallinn.lon, 'car', 3, async () => {
    called = true
    return null
  })
  assert.ok(plan)
  assert.equal(called, false)
  assert.ok(plan.options.every((option) => !option.estimated))
})

test('missing or invalid coordinates produce no options instead of a global suggestion', () => {
  assert.equal(planTripsFrom(Number.NaN, Number.NaN, 'car'), null)
  assert.equal(planTripsFrom(0, Number.POSITIVE_INFINITY, 'cycling'), null)
})

test('the saved trip carries the travel mode and the before/after light pollution', () => {
  const plan = planTripsFrom(tallinn.lat, tallinn.lon, 'cycling')
  assert.ok(plan && plan.options.length > 0)
  const option = plan.options[0]
  const input = tripOptionSaveInput(
    option,
    { label: 'Tallinn', lat: tallinn.lat, lon: tallinn.lon, bortle: plan.origin.bortleClass, source: 'manual' },
    '2026-12-19',
    '2026-12-20',
    'Europe/Tallinn',
  )
  assert.equal(input.travelMode, 'cycling')
  assert.equal(input.origin?.bortle, plan.origin.bortleClass)
  assert.equal(input.origin?.destinationBortle, option.destinationBortle)
  assert.equal(input.origin?.estimated, true)
  assert.equal(input.legs.length, 1)
  assert.equal(input.startDate, '2026-12-19')
  assert.equal(input.legs[0].cityName, option.site.name)
})
