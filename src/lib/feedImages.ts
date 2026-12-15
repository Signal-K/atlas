import { FEED_IMAGE_CREDITS } from './feedImageCredits.ts'

// Photos bundled in public/feed/ (see public/feed/CREDITS.md). Every feed
// entry gets a real image: target-specific when one is sourced, otherwise a
// relevant kind photo. Unknown remote images still win when no local match
// exists, and every local image has a same-origin fallback for broken loads.
export interface FeedImage {
  url: string
  credit: string
  license: string
  fallback: string
}

const LOCAL_PREFIX = '/feed/'
const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
const STAR_SLUGS: Record<string, string> = {
  sirius: 'star-sirius',
  betelgeuse: 'star-betelgeuse',
  antares: 'star-antares',
}
const SHOWER_SLUGS: Record<string, string> = {
  quadrantids: 'meteor-quadrantids',
  lyrids: 'meteor-lyrids',
  'eta-aquariids': 'meteor-eta-aquariids',
  perseids: 'meteor-perseids',
  orionids: 'meteor-orionids',
  leonids: 'meteor-leonids',
  geminids: 'meteor-geminids',
  taurids: 'meteor-taurids',
  ursids: 'meteor-ursids',
}

function normalizeKey(value = ''): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function localExists(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(FEED_IMAGE_CREDITS, slug)
}

function fromSlug(slug: string, fallbackSlug = 'starfield'): FeedImage {
  const safeSlug = localExists(slug) ? slug : fallbackSlug
  const credit = FEED_IMAGE_CREDITS[safeSlug] ?? FEED_IMAGE_CREDITS.starfield
  return {
    url: `${LOCAL_PREFIX}${safeSlug}.jpg`,
    credit: credit?.credit ?? 'Wikimedia Commons',
    license: credit?.license ?? 'Wikimedia Commons',
    fallback: `${LOCAL_PREFIX}${fallbackSlug}.jpg`,
  }
}

function planetFromTokens(key: string): string | null {
  const parts = key.split('-')
  return PLANETS.find(planet => parts.includes(planet)) ?? null
}

function showerFromText(text: string): string | null {
  const value = text.toLowerCase()
  for (const [name, slug] of Object.entries(SHOWER_SLUGS)) {
    const words = name.split('-')
    if (words.every(word => value.includes(word.replace(/s$/, '')))) return slug
  }
  return null
}

function deepSkyFallback(type: string): string {
  const value = type.toLowerCase()
  if (value.includes('galaxy')) return 'm31'
  if (value.includes('cluster')) return 'm13'
  if (value.includes('nebula') || value.includes('remnant')) return 'm42'
  if (value.includes('star')) return 'starfield'
  return 'm42'
}

/** Fallback photo slug for a sky-event kind, before target-specific matches. */
export function fallbackSlugForKind(kind: string, target = ''): string {
  const key = normalizeKey(target)
  const planet = planetFromTokens(key)
  switch (kind) {
    case 'eclipse':
      return key.includes('moon') ? 'eclipse-lunar' : 'eclipse-solar'
    case 'moon_phase':
      return 'moon'
    case 'planet_event':
    case 'conjunction':
      return planet ? `planet-${planet}` : (key.includes('moon') ? 'moon' : 'planet-jupiter')
    case 'meteor_shower':
    case 'fireball':
      return showerFromText(key) ?? 'meteor-perseids'
    case 'iss_pass':
      return 'iss'
    case 'satellite_flare':
      return 'satellite'
    case 'aurora':
      return 'aurora'
    case 'solar_flare':
      return 'solar-flare'
    case 'comet':
      return 'comet'
    case 'asteroid_approach':
      return 'asteroid'
    case 'deep_sky':
    case 'telescope_target':
      return 'm42'
    case 'bright_star':
      return 'starfield'
    case 'night_sky_guide':
    case 'local_night_sky':
    case 'light_pollution_campaign':
      return 'night-sky'
    default:
      return 'starfield'
  }
}

function targetSlug(key: string, kind: string, title = ''): string | null {
  if (!key) return null
  const clean = key.replace(/^(star|body)-/, '')
  // Eclipses need the eclipse photo, not the everyday Sun or Moon photo.
  if (kind === 'eclipse') {
    if (clean.includes('moon')) return 'eclipse-lunar'
    if (clean.includes('sun')) return 'eclipse-solar'
  }
  if (localExists(clean)) return clean
  const planet = planetFromTokens(clean)
  if (planet) return `planet-${planet}`
  if (clean === 'sun') return kind === 'eclipse' ? 'eclipse-solar' : 'moon'
  if (clean === 'moon' || clean.split('-').includes('moon')) {
    if (kind === 'eclipse') return 'eclipse-lunar'
    if (kind === 'planet_event' || kind === 'conjunction') return 'moon'
    return 'moon'
  }
  if (STAR_SLUGS[clean]) return STAR_SLUGS[clean]
  const shower = showerFromText(clean) ?? showerFromText(title)
  if (shower) return shower
  return null
}

/** Cover photo for a sky event (catalogue row, generated target or worldwide event). */
export function eventFeedImage(event: { kind: string; target?: string; title?: string; imageUrl?: string; imageCredit?: string }): FeedImage {
  const key = normalizeKey(event.target ?? '')
  const fallbackSlug = fallbackSlugForKind(event.kind, key)
  const local = targetSlug(key, event.kind, event.title)
  if (local) return fromSlug(local, fallbackSlug)
  if (event.imageUrl) {
    return {
      url: event.imageUrl,
      credit: event.imageCredit ?? 'Wikimedia Commons',
      license: event.imageCredit ?? 'Wikimedia Commons',
      fallback: `${LOCAL_PREFIX}${fallbackSlug}.jpg`,
    }
  }
  return fromSlug(fallbackSlug, fallbackSlug)
}

/** Cover photo for a Sky Dictionary object or deep-sky pick. */
export function targetFeedImage(target: { id: string; kind: string }): FeedImage {
  const key = normalizeKey(target.id)
  const kind = target.kind.toLowerCase()
  if (key.startsWith('body-')) {
    const body = key.slice(5)
    if (body === 'moon') return fromSlug('moon')
    if (PLANETS.includes(body)) return fromSlug(`planet-${body}`, deepSkyFallback(kind))
  }
  if (key.startsWith('star-')) {
    const star = key.slice(5)
    return fromSlug(STAR_SLUGS[star] ?? 'starfield')
  }
  if (localExists(key)) return fromSlug(key)
  const fallback = deepSkyFallback(kind)
  const planet = planetFromTokens(key)
  if (planet) return fromSlug(`planet-${planet}`, fallback)
  return fromSlug(fallback, 'starfield')
}

/** Kind-level fallback photo, useful when only a category is known. */
export function kindFeedImage(kind: string): FeedImage {
  return fromSlug(fallbackSlugForKind(kind), 'starfield')
}

/** Cover photo for a meteor shower from the IMO catalogue. */
export function showerFeedImage(shower: { id?: string; name?: string }): FeedImage {
  const slug = showerFromText(shower.name ?? '') ?? showerFromText(shower.id ?? '')
  return fromSlug(slug ?? 'meteor-perseids', 'meteor-perseids')
}
