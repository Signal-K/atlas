import assert from 'node:assert/strict'
import test from 'node:test'
import { rankLowerLightPollutionSites, skyQualityLabelForScore, skyQualityScore } from '../src/lib/darkSky.ts'
import { saveTripSuggestion, selectTripSuggestions, tripSuggestionInput, tripSuggestionSkyLabel } from '../src/lib/tripSuggestions.ts'

const origin = { lat: 59.437, lon: 24.7536 }

test('nearby trip suggestions are local and rank places darker than Tallinn', () => {
  const rows = rankLowerLightPollutionSites(origin.lat, origin.lon, 5)
  assert.ok(rows.length > 0)
  assert.ok(rows.every(site => site.estimatedTravelMinutes <= 240))
  assert.ok(rows.every(site => site.distanceKm >= 0 && site.lightPollutionDelta > 0))
})

test('empty or invalid origin coordinates return no suggestions instead of a global destination', () => {
  assert.deepEqual(rankLowerLightPollutionSites(Number.NaN, Number.NaN), [])
})

test('sky quality labels are an approachable display of the Bortle score', () => {
  assert.equal(skyQualityScore(1), 5)
  assert.equal(skyQualityLabelForScore(5), 'Very dark')
  assert.equal(skyQualityScore(8), 2)
  assert.equal(tripSuggestionSkyLabel(1), 'Very dark')
  assert.equal(tripSuggestionSkyLabel(5), 'Rural')
})

test('suggestion selector prioritizes darker sky, then proximity, and handles empty results', () => {
  const selected = selectTripSuggestions([
    { id: 'far', distanceKm: 90, lightPollutionDelta: 2 },
    { id: 'near', distanceKm: 20, lightPollutionDelta: 1 },
    { id: 'not-darker', distanceKm: 5, lightPollutionDelta: 0 },
    { id: 'invalid-distance', distanceKm: Number.NaN, lightPollutionDelta: 4 },
  ])
  assert.deepEqual(selected.map(row => row.id), ['far', 'near'])
  assert.deepEqual(selectTripSuggestions([]), [])
})

test('selected dark-sky site becomes one dated stay in the saved trip input', () => {
  const site = { id: 'example', name: 'Example Dark Sky Park', lat: 52, lon: 24, bortleClass: 3, notes: 'Rural sky.' }
  const input = tripSuggestionInput(site, '2026-12-12', '2026-12-13', 'Europe/Tallinn')
  assert.equal(input.startDate, '2026-12-12')
  assert.equal(input.endDate, '2026-12-13')
  assert.equal(input.legs.length, 1)
  assert.equal(input.legs[0].cityName, site.name)
  assert.deepEqual(input.interests, ['deep-sky'])
})

test('save failures remain visible to the calling UI and do not become false success', async () => {
  const site = { id: 'example', name: 'Example Dark Sky Park', lat: 52, lon: 24, bortleClass: 3, notes: 'Rural sky.' }
  await assert.rejects(saveTripSuggestion(site, '2026-12-12', '2026-12-12', 'Europe/Tallinn', async () => {
    throw new Error('offline')
  }), /offline/)
})
