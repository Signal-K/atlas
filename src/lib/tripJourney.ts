// Client for the Cloudflare Pages Function at /trips/journey
// (functions/trips/journey.ts). The function holds the provider key and calls
// the Google Routes API for a public-transport journey time.
//
// Every failure is a value, not a throw: the trip planner keeps its
// straight-line estimate and says the real time is unavailable.
export interface JourneyTime {
  ok: true
  minutes: number
  transfers: number
  distanceKm?: number
  provider: string
}

export interface JourneyUnavailable {
  ok: false
  reason: string
}

export type JourneyResult = JourneyTime | JourneyUnavailable

function clean(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

// The planner asks this before it shows the public-transport action. A deploy
// with no provider key (or no function at all) answers false, and the button
// stays hidden rather than offering a check that cannot work.
export async function fetchTransitAvailability(): Promise<boolean> {
  try {
    const response = await fetch('/trips/journey?status=1', {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return false
    const body = (await response.json()) as { configured?: unknown }
    return body.configured === true
  } catch {
    return false
  }
}

export async function fetchJourneyTime(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): Promise<JourneyResult> {
  const params = new URLSearchParams({ from: `${from.lat},${from.lon}`, to: `${to.lat},${to.lon}` })
  try {
    const response = await fetch(`/trips/journey?${params.toString()}`, {
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json' },
    })
    if (response.status === 404) return { ok: false, reason: 'not_deployed' }
    if (!response.ok) return { ok: false, reason: 'unavailable' }
    const body = (await response.json()) as Record<string, unknown>
    const minutes = clean(body.minutes)
    if (body.ok !== true || minutes === undefined) {
      return { ok: false, reason: typeof body.reason === 'string' ? body.reason : 'unavailable' }
    }
    return {
      ok: true,
      minutes,
      transfers: clean(body.transfers) ?? 0,
      distanceKm: clean(body.distanceKm),
      provider: typeof body.provider === 'string' ? body.provider : 'google-routes',
    }
  } catch {
    return { ok: false, reason: 'offline' }
  }
}
