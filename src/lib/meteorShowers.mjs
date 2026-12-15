import * as Astronomy from 'astronomy-engine'
import sourceCatalogue2026 from '../data/meteor-showers-2026.json' with { type: 'json' }
import sourceCatalogue2027 from '../data/meteor-showers-2027.json' with { type: 'json' }

// The 2026 catalogue keeps its original exported names and version for callers
// and tests written against it. The guide now covers 2027 as well, from the
// IMO 2027 calendar, so December does not run into an empty page after the
// last 2026 shower ends.
export const METEOR_SHOWER_CATALOGUE_VERSION = sourceCatalogue2026.version
export const METEOR_SHOWER_SOURCE = sourceCatalogue2026.source
export const METEOR_SHOWERS_2026 = Object.freeze(sourceCatalogue2026.showers)
export const METEOR_SHOWERS_2027 = Object.freeze(sourceCatalogue2027.showers)
export const METEOR_SHOWER_GUIDE_VERSION = 'imo-2026-2027-v1'

export const METEOR_SHOWER_CATALOGUES = Object.freeze([
  { year: 2026, version: sourceCatalogue2026.version, source: sourceCatalogue2026.source, showers: METEOR_SHOWERS_2026 },
  { year: 2027, version: sourceCatalogue2027.version, source: sourceCatalogue2027.source, showers: METEOR_SHOWERS_2027 },
])

export const METEOR_SHOWERS = Object.freeze(
  [...METEOR_SHOWERS_2026, ...METEOR_SHOWERS_2027].sort(
    (a, b) => a.activityStart.localeCompare(b.activityStart) || a.activityEnd.localeCompare(b.activityEnd) || a.name.localeCompare(b.name),
  ),
)

export function meteorShowerYear(shower) {
  const match = /-(\d{4})$/.exec(shower?.id ?? '')
  if (match) return Number(match[1])
  return Number(shower?.activityStart?.slice(0, 4))
}

export function meteorCatalogueFor(shower) {
  const year = meteorShowerYear(shower)
  return METEOR_SHOWER_CATALOGUES.find((catalogue) => catalogue.year === year) ?? METEOR_SHOWER_CATALOGUES.at(-1)
}

export function findMeteorShower(id) {
  return METEOR_SHOWERS.find((shower) => shower.id === id) ?? null
}

// Active / upcoming / ended is a calendar fact, not a guess from whether a
// dark window exists. An upcoming shower (Ursids before 17 December) used to
// show as "Active" just because the 14-day window search found a future night.
export function showerState(shower, now = new Date()) {
  const startsAt = new Date(`${shower.activityStart}T00:00:00Z`)
  const endsAt = new Date(`${shower.activityEnd}T23:59:59Z`)
  const time = now.getTime()
  if (time < startsAt.getTime()) return { state: 'upcoming', startsAt, endsAt }
  if (time > endsAt.getTime()) return { state: 'ended', startsAt, endsAt }
  return { state: 'active', startsAt, endsAt }
}

function sunAltitude(date, lat, lon) {
  const observer = new Astronomy.Observer(lat, lon, 0)
  const sun = Astronomy.Equator(Astronomy.Body.Sun, date, observer, true, true)
  return Astronomy.Horizon(date, observer, sun.ra, sun.dec).altitude
}
function radiantAltitude(shower, date, lat, lon) {
  const observer = new Astronomy.Observer(lat, lon, 0)
  return Astronomy.Horizon(date, observer, shower.ra / 15, shower.dec).altitude
}
function moonIllumination(date) { return Astronomy.Illumination(Astronomy.Body.Moon, date).phase_fraction * 100 }
function moonInterference(date, lat, lon) {
  const observer = new Astronomy.Observer(lat, lon, 0)
  const moon = Astronomy.Equator(Astronomy.Body.Moon, date, observer, true, true)
  const moonAltitude = Astronomy.Horizon(date, observer, moon.ra, moon.dec).altitude
  const illuminated = moonIllumination(date)
  return moonAltitude > 0 ? illuminated * Math.min(1, (moonAltitude + 5) / 25) : 0
}
function localDate(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
}
export function bestMeteorWindow(shower, place, now = new Date()) {
  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon) || !place.timeZone) return null
  const start = Math.max(Date.parse(`${shower.activityStart}T00:00:00Z`), now.getTime())
  const end = Date.parse(`${shower.activityEnd}T23:59:59Z`)
  if (start > end) return null
  const candidates = []
  for (let t = Math.ceil(start / 600000) * 600000; t <= end; t += 600000) {
    const date = new Date(t)
    const sun = sunAltitude(date, place.lat, place.lon)
    const radiant = radiantAltitude(shower, date, place.lat, place.lon)
    if (sun <= -18 && radiant >= 15) {
      const peakDistance = shower.nominalPeakUtc ? Math.abs(date.getTime() - Date.parse(shower.nominalPeakUtc)) / 86400000 : Math.abs(date.getTime() - Date.parse(`${shower.peakUtcDate}T12:00:00Z`)) / 86400000
      const score = radiant * 0.55 + Math.max(0, -sun - 18) * 0.8 - moonInterference(date, place.lat, place.lon) / 100 * 18 - peakDistance * 1.5
      candidates.push({ date, score, radiant, sun })
    }
  }
  if (!candidates.length) return null
  candidates.sort((a,b)=>b.score-a.score)
  const best = candidates[0]
  const band = candidates.filter(c => localDate(c.date, place.timeZone) === localDate(best.date, place.timeZone) && Math.abs(c.date-best.date) <= 90*60000).sort((a,b)=>a.date-b.date)
  const first = band[0]?.date ?? best.date
  const last = band.at(-1)?.date ?? best.date
  const peak = shower.nominalPeakUtc ? new Date(shower.nominalPeakUtc) : null
  return { start:first, end:last, date:localDate(best.date, place.timeZone), radiantAltitude:Math.round(best.radiant), sunAltitude:Math.round(best.sun), moonPct:Math.round(moonIllumination(best.date)), peak, peakDayLocal:shower.peakUtcDate }
}
export function showersForDate(now = new Date()) {
  return METEOR_SHOWERS.filter(s => Date.parse(`${s.activityEnd}T23:59:59Z`) >= now.getTime())
}
export function featuredMeteorShower(now = new Date()) {
  const upcoming = showersByYear(now).flatMap(([, showers]) => showers)
  return upcoming.find(shower => showerState(shower, now).state === 'active') ?? upcoming[0] ?? null
}
export function showersByYear(now = new Date()) {
  const groups = new Map()
  for (const shower of showersForDate(now)) {
    const year = meteorShowerYear(shower)
    if (!groups.has(year)) groups.set(year, [])
    groups.get(year).push(shower)
  }
  return [...groups].sort((a, b) => a[0] - b[0])
}
export function formatLocalDate(dateKey) {
  return new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${dateKey}T12:00:00Z`))
}
export function formatLocalDateTime(date, timeZone) {
  return new Intl.DateTimeFormat('en',{timeZone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(date)
}
export function localActivityDates(shower, timeZone) {
  // IMO activity and date-only peak fields are published calendar dates, not
  // instants. Converting them through a zone shifts a day in UTC+13/+14.
  void timeZone
  return { start: shower.activityStart, end: shower.activityEnd, peak: shower.peakUtcDate }
}
export function localTimeZonePeak(shower, timeZone) {
 const peak = shower.nominalPeakUtc ? new Date(shower.nominalPeakUtc) : null
 if (peak) return formatLocalDateTime(peak, timeZone)
 if (shower.nominalPeakUtcRange) {
   const match = shower.nominalPeakUtcRange.match(/(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})–(\d{2}):(\d{2}) UTC/)
   if (match) return `${formatLocalDateTime(new Date(`${match[1]}T${match[2]}:${match[3]}:00Z`),timeZone)} – ${formatLocalDateTime(new Date(`${match[1]}T${match[4]}:${match[5]}:00Z`),timeZone)}`
 }
 return `${formatLocalDate(shower.peakUtcDate)} (nominal peak date)`
}
