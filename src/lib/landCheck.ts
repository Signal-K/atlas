// A sampled open-country spot must be on land before Atlas offers it as a
// cycling destination. The elevation service is free and needs no key, and
// open water reads as exactly 0 m, while land can also sit at or below sea
// level near 0 m. This check is therefore deliberately conservative: only a
// non-zero elevation counts as confirmed land.
const ENDPOINT = 'https://api.open-meteo.com/v1/elevation'

export interface LandPoint {
  lat: number
  lon: number
}

export function landFlags(elevations: number[], expected: number): boolean[] | null {
  if (elevations.length !== expected) return null
  // A missing or broken reading is not the same as water: fail the whole check.
  if (!elevations.every(Number.isFinite)) return null
  return elevations.map((value) => value !== 0)
}

// One request returns every point, so three candidate spots cost one call.
// `null` means the check could not run (offline, blocked, bad response).
export async function checkOnLand(points: LandPoint[]): Promise<boolean[] | null> {
  if (points.length === 0) return []
  const latitude = points.map((point) => point.lat.toFixed(4)).join(',')
  const longitude = points.map((point) => point.lon.toFixed(4)).join(',')
  try {
    const response = await fetch(`${ENDPOINT}?latitude=${latitude}&longitude=${longitude}`, {
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return null
    const body = (await response.json()) as { elevation?: unknown }
    if (!Array.isArray(body.elevation)) return null
    return landFlags(body.elevation.map(Number), points.length)
  } catch {
    return null
  }
}
