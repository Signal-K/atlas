// Cloudflare Pages Function: GET /trips/journey?from=lat,lon&to=lat,lon
//
// Keeps the transit provider key on the server and returns one small shape the
// app can display. Provider: Google Routes API with travelMode TRANSIT.
//
// Deploy: add GOOGLE_ROUTES_KEY in Cloudflare Pages -> Settings -> Environment
// variables, for Production and Preview. Without it this route answers
// { ok: false, reason: "not_configured" } and the app keeps its straight-line
// estimate, so an unconfigured deploy is not broken.
//
// Terms note: Google's EEA "No Use With any Map" rule forbids showing route
// descriptions or steps next to a map. Atlas shows only a duration and a
// transfer count; step detail opens in Google Maps through the existing link.
//
// Why not a free pan-European router: Transitous is the obvious technical fit
// but its usage policy forbids commercial use. See
// docs/operations/transit-integration.md.

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'
const FIELD_MASK = 'routes.duration,routes.distanceMeters,routes.legs.steps.travelMode'

interface JourneyEnv {
  GOOGLE_ROUTES_KEY?: string
}

interface JourneyContext {
  request: Request
  env: JourneyEnv
}

interface LatLng {
  latitude: number
  longitude: number
}

export interface JourneyTime {
  ok: true
  provider: 'google-routes'
  minutes: number
  transfers: number
  distanceKm?: number
}

export type JourneyFailure = { ok: false; reason: string }

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

export function parseLatLng(raw: string | null): LatLng | null {
  if (!raw) return null
  const [latText, lonText] = raw.split(',')
  const latitude = Number(latText)
  const longitude = Number(lonText)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

function minutesFromDuration(raw: unknown): number | null {
  if (typeof raw !== 'string') return null
  const seconds = Number(raw.replace(/s$/, ''))
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return Math.ceil(seconds / 60)
}

// Kept pure and exported so the mapping is testable without network access.
export function mapGoogleRoutesResponse(body: unknown): JourneyTime | JourneyFailure {
  const routes = (body as { routes?: unknown } | null)?.routes
  if (!Array.isArray(routes) || routes.length === 0) return { ok: false, reason: 'no_route' }
  const route = routes[0] as {
    duration?: unknown
    distanceMeters?: unknown
    legs?: { steps?: { travelMode?: unknown }[] }[]
  }
  const minutes = minutesFromDuration(route.duration)
  if (minutes === null) return { ok: false, reason: 'bad_upstream' }
  const steps = (route.legs ?? []).flatMap((leg) => leg.steps ?? [])
  const transitSteps = steps.filter((step) => step.travelMode === 'TRANSIT').length
  const distanceKm = typeof route.distanceMeters === 'number'
    ? Math.round(route.distanceMeters / 100) / 10
    : undefined
  return {
    ok: true,
    provider: 'google-routes',
    minutes,
    transfers: Math.max(0, transitSteps - 1),
    ...(distanceKm === undefined ? {} : { distanceKm }),
  }
}

export const onRequestGet = async (context: JourneyContext): Promise<Response> => {
  const url = new URL(context.request.url)
  const key = context.env.GOOGLE_ROUTES_KEY

  // The planner asks this before it shows the public-transport action, so a
  // deploy without a provider key hides the button instead of offering a
  // check that can only answer "not configured".
  if (url.searchParams.get('status') === '1') return json({ configured: Boolean(key) })

  const from = parseLatLng(url.searchParams.get('from'))
  const to = parseLatLng(url.searchParams.get('to'))
  if (!from || !to) return json({ ok: false, reason: 'bad_request' }, 400)

  if (!key) return json({ ok: false, reason: 'not_configured' })

  try {
    const response = await fetch(ROUTES_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify({
        origin: { location: { latLng: from } },
        destination: { location: { latLng: to } },
        travelMode: 'TRANSIT',
        transitPreferences: { routingPreference: 'FEWER_TRANSFERS' },
      }),
    })
    if (!response.ok) return json({ ok: false, reason: 'upstream_error' }, 502)
    return json(mapGoogleRoutesResponse(await response.json()))
  } catch {
    return json({ ok: false, reason: 'upstream_unreachable' }, 502)
  }
}
