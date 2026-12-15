import * as Astronomy from 'astronomy-engine'
import { BRIGHT_STARS } from '../data/brightStars.ts'
import { MESSIER_OBJECTS } from '../data/messierCatalog.ts'
import { CELESTIAL_CATALOG } from '../data/celestialCatalog.ts'

type Gear = 'Naked eye' | 'Binoculars' | 'Telescope'
type Fixed = { raHours: number; decDeg: number }
type Moving = { body: Astronomy.Body }
export type DictionaryTarget = {
  id: string
  name: string
  aliases: string[]
  kind: string
  constellation?: string
  magnitude?: number
  sizeDeg?: number
  position: Fixed | Moving
  minimum: Gear
  recommended: Gear
  description: string
}

const nakedEye = new Set(['m6', 'm7', 'm24', 'm25', 'm31', 'm34', 'm35', 'm39', 'm41', 'm42', 'm44', 'm45', 'm47', 'ngc3372', 'omega-centauri'])
const curated = new Map(CELESTIAL_CATALOG.map(target => [target.id, target.notes]))
const extras = [
  { id: 'ngc3372', name: 'Carina Nebula', type: 'nebula', raHours: 10.752, decDeg: -59.867, magnitude: 1, angularSizeDeg: 2 },
  { id: 'ngc7000', name: 'North America Nebula', type: 'nebula', raHours: 20.974, decDeg: 44.333, magnitude: 4, angularSizeDeg: 2 },
  { id: 'omega-centauri', name: 'Omega Centauri', type: 'globular cluster', raHours: 13.447, decDeg: -47.48, magnitude: 3.9, angularSizeDeg: 0.6 },
]
const titleCase = (text: string) => text.replace(/(^|\s)\S/g, letter => letter.toUpperCase())
const DYNAMIC_BODIES = [Astronomy.Body.Moon, Astronomy.Body.Mercury, Astronomy.Body.Venus, Astronomy.Body.Mars, Astronomy.Body.Jupiter, Astronomy.Body.Saturn]

const targetName = (body: Astronomy.Body) => body === Astronomy.Body.Moon ? 'The Moon' : body
// Put recognisable objects first: the Moon and bright planets, then the
// hand-curated highlights in catalogue order, then Messier objects by number,
// bright stars by magnitude, and finally everything else alphabetically.
// Alphabetical order used to open on catalogue codes such as "1 And" and
// "1 Cas", which made the dictionary look broken to a first-time visitor.
const bodyOrder = new Map(['The Moon', 'Jupiter', 'Saturn', 'Venus', 'Mars', 'Mercury'].map((name, index) => [name, index]))
const curatedOrder = new Map([...curated.keys()].map((id, index) => [id, index]))
function curatedKeyFor(target: DictionaryTarget): string | undefined {
  if (curated.has(target.id)) return target.id
  if (target.id === 'star-1alp-umi') return 'polaris'
  if (target.id.startsWith('star-')) {
    const key = target.id.slice(5)
    if (curated.has(key)) return key
  }
  return undefined
}
function dictionaryRank(target: DictionaryTarget): number {
  if (target.kind === 'Planet' || target.kind === 'Natural satellite') return (bodyOrder.get(target.name) ?? 99)
  const curatedKey = curatedKeyFor(target)
  if (curatedKey) return 100 + (curatedOrder.get(curatedKey) ?? 99)
  const messier = /^m(\d+)$/.exec(target.id)
  if (messier) return 1000 + Number(messier[1])
  if (target.kind === 'Star') return 2000 + (target.magnitude ?? 99)
  return 3000
}

export const DICTIONARY_TARGETS: DictionaryTarget[] = [
  ...DYNAMIC_BODIES.map((body): DictionaryTarget => ({
    id: `body-${body.toLowerCase()}`,
    name: targetName(body),
    aliases: [body],
    kind: body === Astronomy.Body.Moon ? 'Natural satellite' : 'Planet',
    position: { body },
    minimum: 'Naked eye',
    recommended: body === Astronomy.Body.Moon ? 'Binoculars' : 'Naked eye',
    description: body === Astronomy.Body.Moon
      ? 'The Moon changes phase and position from night to night. Binoculars show broad lunar features. Never use unfiltered optics on the Sun.'
      : `${targetName(body)} moves against the background stars. Its position and viewing time change with your date and location. Never point unfiltered optics at the Sun.`,
  })),
  ...BRIGHT_STARS.map((star): DictionaryTarget => {
    const constellation = Astronomy.Constellation(star.raHours, star.decDeg).name
    const name = star.id === '1alp-umi' ? 'Polaris' : star.name
    return {
      id: `star-${star.id}`,
      name,
      aliases: [star.name, star.id, `HR ${star.id}`, ...(star.id === '1alp-umi' ? ['North Star', 'Alpha Ursae Minoris'] : [])],
      kind: 'Star',
      constellation,
      magnitude: star.magnitude,
      position: star,
      minimum: star.magnitude <= 5.5 ? 'Naked eye' : 'Binoculars',
      recommended: 'Binoculars',
      description: curated.get(star.id === '1alp-umi' ? 'polaris' : star.id) ?? `${name} is a star in ${constellation}, with apparent magnitude ${star.magnitude}. A dark, transparent sky makes fainter stars easier to see.`,
    }
  }),
  ...[...MESSIER_OBJECTS, ...extras].map((object): DictionaryTarget => {
    const constellation = Astronomy.Constellation(object.raHours, object.decDeg).name
    const minimum = nakedEye.has(object.id) ? 'Naked eye' :
      object.magnitude <= 6.8 && object.angularSizeDeg >= 0.12 && /cluster|nebula|galaxy/.test(object.type) ? 'Binoculars' : 'Telescope'
    const messier = /^m(\d+)$/.exec(object.id)?.[1]
    return {
      id: object.id,
      name: object.name,
      aliases: messier ? [`M${messier}`, `Messier ${messier}`] : [object.id.replace(/^ngc(\d)/, 'NGC $1')],
      kind: titleCase(object.type),
      constellation,
      magnitude: object.magnitude,
      sizeDeg: object.angularSizeDeg,
      position: object,
      minimum,
      recommended: minimum === 'Naked eye' ? 'Binoculars' : 'Telescope',
      description: curated.get(object.id) ?? `A ${object.type} in ${constellation}. Extended objects can look fainter than their total magnitude suggests.`,
    }
  }),
].sort((a, b) => dictionaryRank(a) - dictionaryRank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }))

export const DICTIONARY_BY_ID = new Map(DICTIONARY_TARGETS.map(target => [target.id, target]))
export const DICTIONARY_KINDS = [...new Set(DICTIONARY_TARGETS.map(target => target.kind))].sort()
export const DICTIONARY_CONSTELLATIONS = [...new Set(DICTIONARY_TARGETS.flatMap(target => target.constellation ? [target.constellation] : []))].sort()

export function targetMatchesQuery(target: DictionaryTarget, query: string): boolean {
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const terms = normalize(query).trim().split(/\s+/)
  const haystack = normalize([target.name, target.id, target.kind, target.constellation, ...target.aliases].join(' '))
  return terms.every(term => haystack.includes(term))
}

export function fitsGear(target: DictionaryTarget, gear: string): boolean {
  if (gear === 'Naked eye') return target.minimum === 'Naked eye'
  if (gear === 'Binoculars') return target.minimum !== 'Telescope'
  return true
}

type Location = { lat: number; lon: number }
type Sample = { at: Date; siderealRad: number }
const toRadians = Math.PI / 180
const step = 20 * 60_000
export function observingSamples(location: Location, now: Date) {
  const observer = new Astronomy.Observer(location.lat, location.lon, 0)
  const samples: Sample[] = []
  const first = now.getTime()
  // Allow twilight for planets and stars, but not ordinary daytime.
  for (let offset = 0; offset < 7 * 24 * 60 * 60_000; offset += step) {
    const at = new Date(first + offset)
    const sun = Astronomy.Equator(Astronomy.Body.Sun, at, observer, true, true)
    if (Astronomy.Horizon(at, observer, sun.ra, sun.dec, 'normal').altitude <= -12) {
      samples.push({ at, siderealRad: (Astronomy.SiderealTime(at) * 15 + location.lon) * toRadians })
    }
  }
  return { observer, samples, latitudeRad: location.lat * toRadians }
}

export function nextObservingSample(target: DictionaryTarget, sky: ReturnType<typeof observingSamples>, before?: Date) {
  const position = target.position
  if ('body' in position) {
    for (const { at } of sky.samples) {
      if (before && at >= before) break
      const eq = Astronomy.Equator(position.body, at, sky.observer, true, true)
      if (Astronomy.Horizon(at, sky.observer, eq.ra, eq.dec, 'normal').altitude >= 15) return at
    }
  } else {
    const dec = position.decDeg * toRadians
    const ra = position.raHours * 15 * toRadians
    const sinOffset = Math.sin(dec) * Math.sin(sky.latitudeRad)
    const cosScale = Math.cos(dec) * Math.cos(sky.latitudeRad)
    const minimum = Math.sin(15 * toRadians)
    if (sinOffset + cosScale < minimum) return null
    for (const { at, siderealRad } of sky.samples) {
      if (before && at >= before) break
      if (sinOffset + cosScale * Math.cos(siderealRad - ra) >= minimum) return at
    }
  }
  return null
}

export function dateKey(date: Date, timeZone?: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function formatViewingDate(date: Date, timeZone?: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)
}
