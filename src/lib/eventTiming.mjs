// Shared clock for list rows and the event detail page.
//
// Showers are stored as a wide UTC window around the event. The Orionids are
// the exception: the stored window is their whole activity, while the peak
// remains computed from the same IMO solar-longitude rule as every shower.
// With coordinates, the display instant is the first dark, radiant-up moment
// after moonset on that peak night. Without coordinates, other showers stay
// at 02:00 local on the catalogue peak's UTC date, and the Orionids use
// 02:00 local on the morning after that date (22 Oct). Every other event
// keeps its start instant. Both surfaces format that instant in the same
// zone and append the abbreviation.

import { meteorMoonFreeInstant } from './eventVisibility.mjs'
import { meteorPeakForYear, SHOWER_PEAKS } from './eventSources/showerPeaks.mjs'

export const METEOR_PEAK_OFFSET_MS = 42 * 3_600_000

export function meteorPeakInstant(startsAtIso, target) {
  const startsAt = new Date(startsAtIso)
  if (!Number.isFinite(startsAt.getTime())) return startsAt
  if (!SHOWER_PEAKS[target]) return new Date(startsAt.getTime() + METEOR_PEAK_OFFSET_MS)
  // Resolve from the year instead of trusting stored starts_at: existing
  // PocketBase rows retain the old fixed-date window until the next ingest.
  // Published windows can open in the year before the peak (Quadrantids 2027
  // starts 28 December 2026 for a 4 January 2027 peak), so pick the computed
  // peak nearest the window start across the neighbouring years.
  const year = startsAt.getUTCFullYear()
  let best = null
  for (const candidateYear of [year - 1, year, year + 1]) {
    const peak = meteorPeakForYear(target, candidateYear)
    const distance = Math.abs(peak.getTime() - startsAt.getTime())
    if (!best || distance < best.distance) best = { peak, distance }
  }
  return best.peak
}

function partsAt(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]))
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  }
}

function offsetAt(date, timeZone) {
  const parts = partsAt(date, timeZone)
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

export function zonedWallTimeToUtc(year, month, day, hour, minute, timeZone) {
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0)
  let candidate = new Date(wall)
  candidate = new Date(wall - offsetAt(candidate, timeZone))
  return new Date(wall - offsetAt(candidate, timeZone))
}

export function meteorBestViewingInstant(startsAtIso, timeZone, coords, target) {
  const peak = meteorPeakInstant(startsAtIso, target)
  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
    try {
      const moonFree = meteorMoonFreeInstant(target, peak, coords.lat, coords.lon)
      if (moonFree) return moonFree
    } catch {
      // Fall through to the civil-time hint when the ephemeris cannot run.
    }
  }
  if (!timeZone) return peak
  try {
    // Use 02:00 local after midnight on the peak night as a location-free
    // suggestion; this keeps the Orionids on the practical 21–22 Oct night.
    const dayOffset = target === 'orionids' ? 1 : 0
    const morning = new Date(Date.UTC(peak.getUTCFullYear(), peak.getUTCMonth(), peak.getUTCDate() + dayOffset))
    return zonedWallTimeToUtc(morning.getUTCFullYear(), morning.getUTCMonth() + 1, morning.getUTCDate(), 2, 0, timeZone)
  } catch {
    return peak
  }
}

export function eventDisplayInstant(event, timeZone, coords) {
  if (event?.kind === 'meteor_shower') return meteorBestViewingInstant(event.startsAt, timeZone, coords, event.target)
  return new Date(event.startsAt)
}

export function timeZoneAbbreviation(iso, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      ...(timeZone ? { timeZone } : {}),
      hour: 'numeric',
      timeZoneName: 'short',
    }).formatToParts(new Date(iso))
    return parts.find((part) => part.type === 'timeZoneName')?.value ?? ''
  } catch {
    return ''
  }
}

export function formatZonedDate(iso, timeZone) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  })
}

export function formatZonedTime(iso, timeZone, hour12 = false) {
  if (!iso) return '—'
  const time = new Date(iso).toLocaleTimeString(undefined, {
    hour: hour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12,
    ...(timeZone ? { timeZone } : {}),
  })
  const zone = timeZoneAbbreviation(iso, timeZone)
  return zone ? `${time} ${zone}` : time
}
