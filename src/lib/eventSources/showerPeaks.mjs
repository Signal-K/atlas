import * as Astronomy from 'astronomy-engine'

// IMO peak solar longitudes and their approximate civil dates from the IMO
// Working List / 2026 Meteor Shower Calendar. Values are J2000 longitudes.
export const SHOWER_PEAKS = Object.freeze({
  quadrantids: { longitude: 283.15, month: 1, day: 3 },
  lyrids: { longitude: 32.32, month: 4, day: 22 },
  eta_aquariids: { longitude: 45.5, month: 5, day: 6 },
  perseids: { longitude: 140.0, month: 8, day: 12 },
  orionids: { longitude: 208.0, month: 10, day: 21 },
  southern_taurids: { longitude: 223.0, month: 11, day: 5 },
  northern_taurids: { longitude: 230.0, month: 11, day: 12 },
  leonids: { longitude: 235.27, month: 11, day: 17 },
  geminids: { longitude: 262.2, month: 12, day: 14 },
  ursids: { longitude: 270.7, month: 12, day: 22 },
})

// IMO longitudes are referred to J2000. Astronomy Engine searches apparent
// longitude of date, so precess the equinox from J2000 to the requested year.
function apparentLongitude(longitude, year) {
  const centuries = (year - 2000) / 100
  const precessionDeg = 1.397 * centuries + 0.00031 * centuries * centuries
  return ((longitude + precessionDeg) % 360 + 360) % 360
}

export function meteorPeakForYear(target, year) {
  const definition = SHOWER_PEAKS[target]
  if (!definition || !Number.isInteger(year)) throw new RangeError(`Unknown meteor shower or year: ${target} ${year}`)
  const searchStart = new Date(Date.UTC(year, definition.month - 1, definition.day - 4))
  const result = Astronomy.SearchSunLongitude(apparentLongitude(definition.longitude, year), searchStart, 10)
  if (!result) throw new Error(`Could not find ${target} solar-longitude peak in ${year}`)
  return result.date
}
