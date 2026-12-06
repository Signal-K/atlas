import type { DarkSkySite } from './darkSky'
import type { SaveTripPlanInput, TripPlan } from './tripPlans'

export function selectTripSuggestions<T extends { distanceKm: number; lightPollutionDelta?: number }>(rows: T[], limit = 5): T[] {
  return rows.filter(row => Number.isFinite(row.distanceKm) && row.distanceKm >= 0 && (row.lightPollutionDelta ?? 0) > 0)
    .sort((a, b) => (b.lightPollutionDelta ?? 0) - (a.lightPollutionDelta ?? 0) || a.distanceKm - b.distanceKm)
    .slice(0, limit)
}

export function tripSuggestionSkyLabel(bortleClass: number): string {
  if (bortleClass <= 2) return 'Very dark'
  if (bortleClass <= 4) return 'Dark'
  if (bortleClass <= 6) return 'Rural'
  return 'City glow'
}

export function tripSuggestionInput(site: DarkSkySite, startDate: string, endDate: string, timeZone?: string): SaveTripPlanInput {
  const cityKey = `${site.name}-${site.lat.toFixed(2)}-${site.lon.toFixed(2)}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
  const leg = { id: `stay-${crypto.randomUUID()}`, cityKey, cityName: site.name, lat: site.lat, lon: site.lon, timeZone, startDate, endDate }
  return { startDate, endDate, legs: [leg], equipment: ['naked_eye'], interests: ['deep-sky'] }
}

/** Keep the save boundary injectable so failures and account gates can be checked without PocketBase. */
export async function saveTripSuggestion(
  site: DarkSkySite,
  startDate: string,
  endDate: string,
  timeZone: string | undefined,
  save: (input: SaveTripPlanInput) => Promise<TripPlan>,
) {
  return save(tripSuggestionInput(site, startDate, endDate, timeZone))
}
