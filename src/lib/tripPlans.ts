import { pb } from './pocketbase'
import { parsePbDate } from './pocketbaseDate'
import type { City } from './cities'
import { syncXpLedgerSoon } from './xpLedger'

export const TRIP_MAX_LEGS = 6

// Must match the travel_mode select values in the PocketBase migration and
// the TravelMode enum in the iOS app.
export const TRAVEL_MODE_IDS = ['cycling', 'transit', 'car'] as const
export type TravelModeId = (typeof TRAVEL_MODE_IDS)[number]

// Snapshot of the search that produced a saved trip, so it still reads
// "7 -> 2" after the user moves or the local light-pollution estimate changes.
export interface TripOrigin {
  label: string
  lat: number
  lon: number
  bortle: number
  destinationBortle?: number
  distanceKm?: number
  travelMinutes?: number
  source?: string
  estimated?: boolean
}

export interface TripLeg {
  // A city can occur more than once in a journey (for example, outbound and
  // return stays). City/date is not a durable identity: guides, React rows,
  // and edits must refer to this particular stay rather than the city.
  id: string
  cityKey: string
  cityName: string
  lat: number
  lon: number
  timeZone?: string
  startDate: string // 'YYYY-MM-DD'
  endDate: string
}

export type ViewingInstrumentId = 'naked_eye' | 'binoculars' | 'telescope'

export const VIEWING_INSTRUMENTS: { id: ViewingInstrumentId; label: string }[] = [
  { id: 'naked_eye', label: 'Naked eye' },
  { id: 'binoculars', label: 'Binoculars' },
  { id: 'telescope', label: 'Telescope' },
]

export interface TripLegGuide {
  bortleClass: number
  skyQualityLabel: string
  moonIlluminationPct: number
  milkyWayVisible: 'yes' | 'marginal' | 'no'
  narrative: string
  generatedAt: string
}

export interface TripPlan {
  id: string
  startDate: string
  endDate: string
  legs: TripLeg[]
  // Viewing instruments (VIEWING_INSTRUMENTS ids) plus, optionally, a
  // DeviceId from cameraProfiles.ts for phone-specific photography tips.
  equipment: string[]
  // EVENT_CATEGORIES ids from eventCategories.ts.
  interests: string[]
  guides: Record<string, TripLegGuide> // keyed by TripLeg.id
  travelMode?: TravelModeId
  origin?: TripOrigin
}

function cityKey(city: City): string {
  return `${city.name}-${city.lat.toFixed(2)}-${city.lon.toFixed(2)}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
}

export function makeLeg(city: City, startDate: string, endDate: string): TripLeg {
  return {
    id: `stay-${crypto.randomUUID()}`,
    cityKey: cityKey(city),
    cityName: city.name,
    lat: city.lat,
    lon: city.lon,
    timeZone: city.timeZone,
    startDate,
    endDate,
  }
}

// Date order is a product invariant, not a presentation preference. Keep it
// in one helper so the builder, saved plan, active-location resolver, and
// planner summary cannot diverge when stops were added out of order.
export function sortTripLegs(legs: TripLeg[]): TripLeg[] {
  return [...legs].sort((a, b) =>
    a.startDate.localeCompare(b.startDate) ||
    a.endDate.localeCompare(b.endDate) ||
    a.cityName.localeCompare(b.cityName) ||
    a.id.localeCompare(b.id),
  )
}

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function tripLegIssues(legs: TripLeg[]): string[] {
  const issues: string[] = []
  const ordered = sortTripLegs(legs)
  const seenIds = new Set<string>()
  for (const leg of ordered) {
    if (!leg.id || seenIds.has(leg.id)) issues.push('Every stay needs its own identity.')
    seenIds.add(leg.id)
    if (!isDateKey(leg.startDate) || !isDateKey(leg.endDate) || leg.endDate < leg.startDate) {
      issues.push(`${leg.cityName || 'This stay'} needs valid arrival and departure dates.`)
    }
  }
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].startDate <= ordered[i - 1].endDate) {
      issues.push(`${ordered[i - 1].cityName} and ${ordered[i].cityName} overlap on the same nights.`)
    }
  }
  return issues
}

function legIdForLegacyRecord(leg: Omit<TripLeg, 'id'>, index: number): string {
  return `legacy-${leg.cityKey}-${leg.startDate}-${leg.endDate}-${index}`.replace(/[^a-zA-Z0-9-]/g, '-')
}

function parseTripRecord(record: Record<string, unknown>): TripPlan {
  const rawLegs = safeParseArray<Omit<TripLeg, 'id'> & Partial<Pick<TripLeg, 'id'>>>(record.legs_json as string)
  const legs = sortTripLegs(rawLegs.map((leg, index) => ({ ...leg, id: leg.id || legIdForLegacyRecord(leg, index) })))
  return {
    id: record.id as string,
    startDate: (record.start_date as string)?.slice(0, 10),
    endDate: (record.end_date as string)?.slice(0, 10),
    legs,
    equipment: safeParseArray<string>(record.equipment_json as string),
    interests: safeParseArray<string>(record.interests_json as string),
    guides: safeParseObject<Record<string, TripLegGuide>>(record.guide_json as string) ?? {},
    travelMode: TRAVEL_MODE_IDS.includes(record.travel_mode as TravelModeId)
      ? (record.travel_mode as TravelModeId)
      : undefined,
    origin: safeParseObject<TripOrigin>(record.origin_json as string) ?? undefined,
  }
}

function safeParseArray<T>(raw: string | undefined): T[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function safeParseObject<T>(raw: string | undefined): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

// Every trip in the account's plan, earliest first. A plan holds more than
// one trip (a weekend away this month, another next month).
export async function listTripPlans(): Promise<TripPlan[]> {
  const userId = pb.authStore.record?.id
  if (!userId || !pb.authStore.isValid) return []
  try {
    const records = await pb.collection('atlas_trip_plans').getFullList({
      filter: pb.filter('user = {:user}', { user: userId }),
      sort: 'start_date',
    })
    return records.map(parseTripRecord)
  } catch {
    return []
  }
}

// The trip in force today, else the next one starting, else the latest one.
// The feed uses this to show the sky where the user will actually be.
export async function getActiveTripPlan(date: Date = new Date()): Promise<TripPlan | null> {
  const trips = await listTripPlans()
  if (trips.length === 0) return null
  const covering = trips.find((trip) => tripCoversDate(trip, date))
  if (covering) return covering
  const todayKey = dateKeyForTimeZone(date)
  const upcoming = trips.filter((trip) => trip.startDate > todayKey)
  return upcoming[0] ?? trips[trips.length - 1]
}

export interface SaveTripPlanInput {
  startDate: string
  endDate: string
  legs: TripLeg[]
  equipment: string[]
  interests: string[]
  travelMode?: TravelModeId
  origin?: TripOrigin
}

// Adds a new trip to the plan. This never replaces an existing trip: the plan
// is a list of dated trips, and the feed resolves which one is in force.
export async function saveTripPlan(input: SaveTripPlanInput): Promise<TripPlan> {
  const userId = pb.authStore.record?.id
  if (!userId || !pb.authStore.isValid) throw new Error('Sign in to plan a trip.')
  const legs = sortTripLegs(input.legs)
  const issues = tripLegIssues(legs)
  if (legs.length === 0) throw new Error('Add at least one stay before saving your trip.')
  if (issues.length > 0) throw new Error(issues.join(' '))
  const startDate = legs[0].startDate
  const endDate = legs.at(-1)!.endDate

  const payload = {
    user: userId,
    // The enclosing dates are derived from the canonical legs. Never trust a
    // stale builder summary to describe a saved itinerary.
    start_date: startDate,
    end_date: endDate,
    legs_json: JSON.stringify(legs),
    equipment_json: JSON.stringify(input.equipment),
    interests_json: JSON.stringify(input.interests),
    guide_json: '{}',
    guide_generated_at: null,
    travel_mode: input.travelMode ?? '',
    origin_json: input.origin ? JSON.stringify(input.origin) : '',
  }

  const record = await pb.collection('atlas_trip_plans').create(payload)
  const trip = parseTripRecord(record)
  // A paid itinerary is also an active location source. Notify the running
  // shell immediately rather than waiting for its periodic re-check.
  window.dispatchEvent(new Event('atlas:trip-plan-changed'))
  void syncXpLedgerSoon()
  return trip
}

export async function deleteTripPlan(id: string): Promise<void> {
  await pb.collection('atlas_trip_plans').delete(id)
  window.dispatchEvent(new Event('atlas:trip-plan-changed'))
}

// Persists a freshly generated guide for one leg, merging into whatever
// guides already exist for other legs on the same trip.
export async function saveTripLegGuide(trip: TripPlan, legId: string, guide: TripLegGuide): Promise<TripPlan> {
  const guides = { ...trip.guides, [legId]: guide }
  const record = await pb.collection('atlas_trip_plans').update(trip.id, {
    guide_json: JSON.stringify(guides),
    guide_generated_at: new Date().toISOString(),
  })
  return parseTripRecord(record)
}

// The leg covering `date` (defaults to now), if any -- mirrors trips.ts's
// activeTripFor() but across a multi-city plan's legs.
export function activeLegFor(trip: TripPlan, date: Date = new Date()): TripLeg | null {
  return sortTripLegs(trip.legs).find((leg) => {
    const key = dateKeyForTimeZone(date, leg.timeZone)
    return leg.startDate <= key && key <= leg.endDate
  }) ?? null
}

export function tripCoversDate(trip: TripPlan, date: Date = new Date()): boolean {
  return activeLegFor(trip, date) != null
}

// Re-exported so callers formatting guide_generated_at don't need to reach
// into pocketbaseDate.ts themselves.
export function parseGuideGeneratedAt(raw: string | undefined): Date | null {
  return raw ? parsePbDate(raw) : null
}

// Dates on an itinerary are dates at the destination, not UTC dates and not
// necessarily the viewer's device date. A late-evening flight can otherwise
// make Atlas switch a stop a calendar day early or late.
export function dateKeyForTimeZone(date: Date, timeZone?: string): string {
  if (!timeZone) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    return `${values.year}-${values.month}-${values.day}`
  } catch {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
}
