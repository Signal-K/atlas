import * as Astronomy from 'astronomy-engine'
import sourceCatalogue from '../data/meteor-showers-2026.json' with { type: 'json' }

export const METEOR_SHOWER_CATALOGUE_VERSION = sourceCatalogue.version
export const METEOR_SHOWER_SOURCE = sourceCatalogue.source
export const METEOR_SHOWERS_2026 = Object.freeze(sourceCatalogue.showers)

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
  for (let t = Math.ceil(start / 600000) * 600000; t <= Math.min(end, now.getTime()+14*86400000); t += 600000) {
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
  return { start:first, end:last, date:localDate(best.date, place.timeZone), radiantAltitude:Math.round(best.radiant), sunAltitude:Math.round(best.sun), moonPct:Math.round(moonIllumination(best.date)), peak, peakDayLocal:localDate(new Date(`${shower.peakUtcDate}T12:00:00Z`), place.timeZone) }
}
export function showersForDate(now = new Date()) {
  return METEOR_SHOWERS_2026.filter(s => Date.parse(`${s.activityEnd}T23:59:59Z`) >= now.getTime())
}
export function formatLocalDateTime(date, timeZone) {
  return new Intl.DateTimeFormat('en',{timeZone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(date)
}
export function localActivityDates(shower, timeZone) {
  const start = new Date(`${shower.activityStart}T12:00:00Z`)
  const end = new Date(`${shower.activityEnd}T12:00:00Z`)
  return { start:localDate(start,timeZone), end:localDate(end,timeZone), peak:localDate(new Date(`${shower.peakUtcDate}T12:00:00Z`),timeZone) }
}
export function localPeakInstant(shower) { return shower.nominalPeakUtc ? new Date(shower.nominalPeakUtc) : null }
export function localTimeZonePeak(shower, timeZone) {
 const d=localPeakInstant(shower)
 if (d) return formatLocalDateTime(d,timeZone)
 if (shower.nominalPeakUtcRange) {
   const match = shower.nominalPeakUtcRange.match(/(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})–(\d{2}):(\d{2}) UTC/)
   if (match) return `${formatLocalDateTime(new Date(`${match[1]}T${match[2]}:${match[3]}:00Z`),timeZone)} – ${formatLocalDateTime(new Date(`${match[1]}T${match[4]}:${match[5]}:00Z`),timeZone)}`
 }
 return `${new Intl.DateTimeFormat('en',{timeZone,weekday:'short',month:'short',day:'numeric'}).format(new Date(`${shower.peakUtcDate}T12:00:00Z`))} (nominal peak date)`
}
