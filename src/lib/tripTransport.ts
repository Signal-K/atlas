// Transport-aware dark-sky trip planning (first slice).
//
// A trip option is "go this far, by this means, and the sky gets this much
// darker". Distances are straight-line estimates. There is no routing or
// timetable provider yet, so the copy must never call these real journey times.
import {
  DARK_SKY_SITES,
  estimateLightPollution,
  skyQualityLabelForScore,
  skyQualityScore,
  type DarkSkySite,
  type LightPollutionEstimate,
} from './darkSky.ts'
import { haversineKm } from './cities.ts'
import type { SaveTripPlanInput, TravelModeId } from './tripPlans'
import { tripSuggestionInput } from './tripSuggestions.ts'
import { checkOnLand, type LandPoint } from './landCheck.ts'

export interface TravelMode {
  id: TravelModeId
  label: string
  // Coarse average speed used only for a proximity estimate.
  assumedSpeedKmh: number
  // Hard ceiling for this mode, including access time.
  maxMinutes: number
  // Getting to the vehicle / stop and from the stop to the site.
  accessMinutes: number
  note: string
}

export const TRAVEL_MODES: TravelMode[] = [
  {
    id: 'cycling',
    label: 'Cycling',
    assumedSpeedKmh: 15,
    maxMinutes: 120,
    accessMinutes: 0,
    note: 'Straight-line estimate at a relaxed 15 km/h, up to two hours each way. Roads and hills are not included.',
  },
  {
    id: 'transit',
    label: 'Public transport',
    assumedSpeedKmh: 45,
    maxMinutes: 150,
    accessMinutes: 20,
    note: 'Adds 20 minutes to reach stops. No timetable or interchange is included.',
  },
  {
    id: 'car',
    label: 'Car',
    assumedSpeedKmh: 70,
    maxMinutes: 240,
    accessMinutes: 0,
    note: 'Straight-line estimate. Traffic, parking and actual roads are not included.',
  },
]

export function travelModeFor(id: TravelModeId): TravelMode {
  return TRAVEL_MODES.find((mode) => mode.id === id) ?? TRAVEL_MODES[0]
}

// How far a mode can reach inside its own time budget. Access time is part of
// the budget, so public transport reaches less than its speed suggests.
export function travelModeReachKm(id: TravelModeId): number {
  const mode = travelModeFor(id)
  return Math.max(0, (mode.assumedSpeedKmh * (mode.maxMinutes - mode.accessMinutes)) / 60)
}

export interface TripOption {
  site: DarkSkySite
  mode: TravelModeId
  distanceKm: number
  travelMinutes: number
  destinationBortle: number
  destinationSkyScore: 1 | 2 | 3 | 4 | 5
  destinationSkyLabel: string
  // Positive means the destination sky is darker than home.
  bortleGain: number
  // True for a sampled rural point rather than a named dark-sky place.
  estimated?: boolean
}

export interface TripPlanOptions {
  mode: TravelModeId
  origin: LightPollutionEstimate
  reachKm: number
  options: TripOption[]
  // When nothing is inside reach, the closest place outside it -- so the
  // empty state can say "the nearest is X, further than a comfortable ride"
  // instead of leaving the user with nothing.
  nearestBeyondReach?: { site: DarkSkySite; distanceKm: number; travelMinutes: number }
  // Estimated spots dropped because they sit over water.
  skippedWater?: number
  // True when the land check could not run, so no estimated spot was offered.
  landUnconfirmed?: boolean
}

export type LandChecker = (points: LandPoint[]) => Promise<boolean[] | null>

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
// Sample closer than the limit too: a 10 km ride beats a 22 km ride for the
// same one-step gain.
const ESCAPE_RINGS = [0.45, 0.7, 1]
const ESCAPE_NOTE =
  'Estimated rural sky. No named dark-sky place is listed here, so check access and the route before you go.'

function pointAt(lat: number, lon: number, bearingDeg: number, km: number) {
  const bearing = (bearingDeg * Math.PI) / 180
  const latDelta = (km / 111.32) * Math.cos(bearing)
  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180))
  const lonDelta = ((km / (111.32 * cosLat)) * Math.sin(bearing))
  return { lat: lat + latDelta, lon: lon + lonDelta }
}

function toOption(
  site: DarkSkySite,
  mode: TravelMode,
  origin: LightPollutionEstimate,
  distanceKm: number,
): TripOption {
  const score = skyQualityScore(site.bortleClass)
  return {
    site,
    mode: mode.id,
    distanceKm,
    travelMinutes: Math.round(mode.accessMinutes + (distanceKm / mode.assumedSpeedKmh) * 60),
    destinationBortle: site.bortleClass,
    destinationSkyScore: score,
    destinationSkyLabel: skyQualityLabelForScore(score),
    bortleGain: origin.bortleClass - site.bortleClass,
  }
}

// Cycling has no named reserve within a bike ride of most cities, so the
// planner samples open country around the user and keeps the nearest point
// that actually has a darker estimated sky. These are estimated spots, not
// listed sites, and the UI labels them that way.
function estimatedEscapes(
  lat: number,
  lon: number,
  mode: TravelMode,
  origin: LightPollutionEstimate,
  reachKm: number,
  limit: number,
): TripOption[] {
  // One spot per ring, so the list offers a short ride and a longer one rather
  // than three identical distances in different directions.
  const options: TripOption[] = []
  const usedDirections = new Set<string>()
  for (const ring of ESCAPE_RINGS) {
    const distanceKm = reachKm * ring
    const candidates: { direction: string; option: TripOption }[] = []
    COMPASS.forEach((direction, index) => {
      const point = pointAt(lat, lon, index * 45, distanceKm)
      const sky = estimateLightPollution(point.lat, point.lon)
      const gain = origin.bortleClass - sky.bortleClass
      if (gain <= 0) return
      const site: DarkSkySite = {
        id: `estimated-${direction}-${Math.round(distanceKm)}`,
        name: `Open countryside ${Math.round(distanceKm)} km ${direction}`,
        lat: point.lat,
        lon: point.lon,
        bortleClass: sky.bortleClass,
        notes: ESCAPE_NOTE,
      }
      const score = skyQualityScore(site.bortleClass)
      candidates.push({
        direction,
        option: {
          site,
          mode: mode.id,
          distanceKm,
          travelMinutes: Math.round(mode.accessMinutes + (distanceKm / mode.assumedSpeedKmh) * 60),
          destinationBortle: site.bortleClass,
          destinationSkyScore: score,
          destinationSkyLabel: skyQualityLabelForScore(score),
          bortleGain: gain,
          estimated: true,
        },
      })
    })
    if (candidates.length === 0) continue
    // Best sky for this distance, preferring a direction not already offered.
    const maxGain = Math.max(...candidates.map((candidate) => candidate.option.bortleGain))
    const pick = candidates.find((candidate) => candidate.option.bortleGain === maxGain && !usedDirections.has(candidate.direction))
      ?? candidates.find((candidate) => candidate.option.bortleGain === maxGain)
    if (!pick) continue
    usedDirections.add(pick.direction)
    options.push(pick.option)
  }
  return options.sort((a, b) => b.bortleGain - a.bortleGain || a.distanceKm - b.distanceKm).slice(0, limit)
}

// Ranks the curated dark-sky catalog for one transport mode. The goal is the
// nearest place with a darker sky, so listed places darker than home are
// ordered by distance. If none is inside reach, estimated open-country spots
// fill the list; only if those are no darker either do we show the nearest
// reachable places and label them as the brightest match.
export function planTripsFrom(
  lat: number,
  lon: number,
  modeId: TravelModeId,
  limit = 3,
): TripPlanOptions | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const mode = travelModeFor(modeId)
  const origin = estimateLightPollution(lat, lon)
  const reachKm = travelModeReachKm(modeId)

  const rows = DARK_SKY_SITES.map((site) => toOption(site, mode, origin, haversineKm({ lat, lon }, site)))
    .filter((option) => Number.isFinite(option.distanceKm))

  const reachable = rows.filter((option) => option.travelMinutes <= mode.maxMinutes)
  const listedDarker = reachable
    .filter((option) => option.bortleGain > 0)
    .sort((a, b) => a.distanceKm - b.distanceKm)

  const options = listedDarker.length > 0
    ? listedDarker.slice(0, limit)
    : (() => {
        const escapes = estimatedEscapes(lat, lon, mode, origin, reachKm, limit)
        return escapes.length > 0 ? escapes : reachable.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit)
      })()

  const beyond = rows
    .filter((option) => option.travelMinutes > mode.maxMinutes)
    .sort((a, b) => a.distanceKm - b.distanceKm)[0]

  return {
    mode: modeId,
    origin,
    reachKm,
    options,
    nearestBeyondReach: beyond
      ? { site: beyond.site, distanceKm: beyond.distanceKm, travelMinutes: beyond.travelMinutes }
      : undefined,
  }
}

// Adds the land check to the estimate. An estimated spot over water is never
// offered, and if the check cannot run, estimated spots are withheld rather
// than sending someone into a bay. Named dark-sky reserves are unaffected.
export async function planTripsOnLand(
  lat: number,
  lon: number,
  modeId: TravelModeId,
  limit = 3,
  checkLand: LandChecker = checkOnLand,
): Promise<TripPlanOptions | null> {
  const plan = planTripsFrom(lat, lon, modeId, limit)
  if (!plan) return null
  const estimated = plan.options.filter((option) => option.estimated)
  if (estimated.length === 0) return plan

  const flags = await checkLand(estimated.map((option) => ({ lat: option.site.lat, lon: option.site.lon })))
  if (!flags) {
    return {
      ...plan,
      options: plan.options.filter((option) => !option.estimated),
      landUnconfirmed: true,
      skippedWater: estimated.length,
    }
  }

  const water = new Set(estimated.filter((_, index) => flags[index] === false).map((option) => option.site.id))
  return {
    ...plan,
    options: plan.options.filter((option) => !water.has(option.site.id)),
    skippedWater: water.size,
  }
}

// The payload saved to the user's plan. The origin snapshot is stored next to
// the destination so a saved trip can still show "7 -> 2" after the user moves
// or the local estimate changes.
export function tripOptionSaveInput(
  option: TripOption,
  origin: { label: string; lat: number; lon: number; bortle: number; source?: string },
  startDate: string,
  endDate: string,
  timeZone?: string,
): SaveTripPlanInput {
  const base = tripSuggestionInput(option.site, startDate, endDate, timeZone)
  return {
    ...base,
    travelMode: option.mode,
    origin: {
      label: origin.label,
      lat: origin.lat,
      lon: origin.lon,
      bortle: origin.bortle,
      destinationBortle: option.destinationBortle,
      distanceKm: Math.round(option.distanceKm),
      travelMinutes: option.travelMinutes,
      source: origin.source,
      estimated: option.estimated,
    },
  }
}
