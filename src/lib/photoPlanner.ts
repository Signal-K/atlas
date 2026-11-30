import * as Astronomy from 'astronomy-engine'
import { getDeepSkyObjects, getSolarSystemObjects, horizontalForEquatorial, type SkyMapObject } from './skyMapLayers'
import { getHorizontalPosition } from './skyPosition'
import { tonightWindowForTimeZone } from './timeZone'

export type PhotoGear = 'phone' | 'phone_scope' | 'smart_scope'
type PhotoKind = 'moon' | 'planet' | 'deep_sky' | 'milky_way' | 'star_trails'
export interface PhotoTarget {
  id: string
  title: string
  kind: PhotoKind
  bestTime: string
  direction: string
  altitude: number | null
  reason: string
  howTo: string
  score: number
}

const GUIDE: Record<PhotoKind, Record<PhotoGear, string>> = {
  moon: {
    phone: 'Use the camera’s normal photo mode on a tripod. Tap the Moon and lower exposure until its detail appears; use the timer.',
    phone_scope: 'Centre the Moon at low power, fit the phone adapter, tap the bright disc and lower exposure. Use a timer.',
    smart_scope: 'Select the Moon and use the app’s lunar or solar-system mode. Let the scope focus and take a short video or still.',
  },
  planet: {
    phone: 'Use night mode with your phone on a tripod and a short timer. Keep the planet small in a wide frame; it will look like a bright point.',
    phone_scope: 'Centre the planet at low power, attach the phone, then record a short video. Tap to focus and reduce exposure so it is not blown out.',
    smart_scope: 'Find the planet in the app and select planetary mode. Focus carefully and record a short video; planets need different settings from deep sky.',
  },
  deep_sky: {
    phone: 'Find a dark site, brace your phone on a tripod and use its longest available night mode with a timer. Expect a faint patch; a smart telescope will show more.',
    phone_scope: 'Find the target in the eyepiece first, attach the phone and try night mode with a timer. Keep expectations modest: faint objects are difficult without tracking.',
    smart_scope: 'Select the object in the Seestar or Dwarf app, let it align and focus, then start its automatic deep-sky capture. Check the preview after a few minutes.',
  },
  milky_way: {
    phone: 'Go well away from city lights. Use a tripod, wide lens and night or astrophotography mode; try 10–20 seconds and a timer.',
    phone_scope: 'Leave the phone off the telescope for a wide view. Use a tripod and night or astrophotography mode; try 10–20 seconds and a timer.',
    smart_scope: 'The Milky Way is too wide for most smart-scope fields. Use a phone on a tripod in night mode, or choose a smaller nebula in the scope app.',
  },
  star_trails: {
    phone: 'Mount the phone on a tripod, point away from bright lights and use star-trail mode if available. Otherwise take repeated short night exposures and combine them later.',
    phone_scope: 'Use the phone without the scope on a tripod. Try star-trail mode or repeated short exposures; keep the frame and phone still.',
    smart_scope: 'Star trails need a fixed wide view, not tracking. Use a phone on a tripod and its star-trail mode, or choose a deep-sky target in the scope app.',
  },
}

// Sample the remaining night at 30-minute intervals. Objects are included only
// above a practical horizon and in sufficiently dark twilight; results describe
// the best sampled time, not a promise of clear sky or an exact transit.
export function buildPhotoTargets(lat: number, lon: number, now: Date, timeZone: string | undefined, gear: PhotoGear, moonIlluminationPct: number): PhotoTarget[] {
  const { end } = tonightWindowForTimeZone(now, timeZone)
  const best = new Map<string, { object: SkyMapObject; time: Date }>()
  let trailTime: Date | null = null
  let milkyWay: { time: Date; altitude: number; direction: string } | null = null
  for (let ms = now.getTime(); ms <= end.getTime(); ms += 30 * 60_000) {
    const time = new Date(ms)
    const sunAlt = getHorizontalPosition(Astronomy.Body.Sun, time, lat, lon).altitudeDeg
    if (sunAlt > -6) continue
    const moon = getHorizontalPosition(Astronomy.Body.Moon, time, lat, lon)
    const moonGlare = moon.altitudeDeg > 0 && moonIlluminationPct >= 60
    const objects = getSolarSystemObjects(time, lat, lon).filter(o => o.kind === 'moon' || (o.kind === 'planet' && (o.magnitude ?? 99) <= 3))
    if (sunAlt <= -12) {
      trailTime ??= time
      if (!moonGlare && sunAlt <= -18) {
        const core = horizontalForEquatorial(time, lat, lon, 17.76, -29)
        if (core.altitudeDeg >= 15 && (!milkyWay || core.altitudeDeg > milkyWay.altitude)) milkyWay = { time, altitude: core.altitudeDeg, direction: core.compassLabel }
      }
      objects.push(...getDeepSkyObjects(time, lat, lon).filter(o => (o.magnitude ?? 99) <= (gear === 'smart_scope' ? 8 : 5)))
    }
    for (const object of objects) {
      if (object.altitudeDeg < 20 || (object.kind === 'deep_sky' && moonGlare)) continue
      const previous = best.get(object.id)
      if (!previous || object.altitudeDeg > previous.object.altitudeDeg) best.set(object.id, { object, time })
    }
  }
  const results: PhotoTarget[] = []
  for (const { object, time } of best.values()) {
    const kind = object.kind as 'moon' | 'planet' | 'deep_sky'
    const score = (kind === 'moon' ? 100 : kind === 'planet' ? 85 : gear === 'smart_scope' ? 80 : 48) + object.altitudeDeg / 10 - (kind === 'deep_sky' ? (object.magnitude ?? 8) : 0)
    results.push({ id: object.id, title: object.name, kind, bestTime: time.toISOString(), direction: object.compassLabel, altitude: object.altitudeDeg, score, howTo: GUIDE[kind][gear], reason: kind === 'deep_sky' ? 'A faint target best attempted under a dark sky.' : `${Math.round(object.altitudeDeg)}° above the horizon at this time.` })
  }
  if (milkyWay) results.push({ id: 'milky-way', title: 'Milky Way core', kind: 'milky_way', bestTime: milkyWay.time.toISOString(), direction: milkyWay.direction, altitude: milkyWay.altitude, score: 65, howTo: GUIDE.milky_way[gear], reason: 'The galactic core is above the horizon in a dark, low-moonlight window. A dark site is essential.' })
  if (trailTime) results.push({ id: 'star-trails', title: 'Star trails', kind: 'star_trails', bestTime: trailTime.toISOString(), direction: 'Any clear direction', altitude: null, score: 55, howTo: GUIDE.star_trails[gear], reason: 'A wide-field option whenever the sky is dark enough; choose a clear view away from lights.' })
  return results.sort((a, b) => b.score - a.score).slice(0, 8)
}
