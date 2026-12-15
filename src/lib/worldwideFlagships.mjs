// Worldwide events for visitors who have not set a location yet.
//
// The deterministic event sources already seed the curated catalogue (see
// scripts/seed-curated-window.mjs). Computing them in the client gives the
// no-location Feed a real calendar even when the cached catalogue only covers
// the next few days, or when the backend is unreachable. Every event here is
// global: it carries no latitude/longitude and claims no local visibility.
import { fetchEvents as fetchEclipseEvents } from './eventSources/eclipses.mjs'
import { fetchEvents as fetchMeteorShowerEvents } from './eventSources/meteor-showers.mjs'
import { fetchEvents as fetchMoonPhaseEvents } from './eventSources/moon-phase.mjs'
import { fetchEvents as fetchPlanetEvents } from './eventSources/planets.mjs'
import { fetchEvents as fetchConjunctionEvents } from './eventSources/conjunctions.mjs'

const FLAGSHIP_HORIZON_DAYS = 365
const OTHER_HORIZON_DAYS = 60
const FLAGSHIP_KINDS = new Set(['eclipse', 'meteor_shower'])
const WORLDWIDE_OTHER_KINDS = new Set(['moon_phase', 'planet_event', 'conjunction'])
const GENERATED_WORLDWIDE_EVENT_PREFIX = 'worldwide-'

// Same tolerance the catalogue upsert uses to treat two rows as the same
// occurrence (scripts/seed-curated-window.mjs).
const MATCH_WINDOW_MS = 2 * 86_400_000

export function isFlagshipKind(kind) {
  return FLAGSHIP_KINDS.has(kind)
}

export function isGeneratedWorldwideEventId(id) {
  return typeof id === 'string' && id.startsWith(GENERATED_WORLDWIDE_EVENT_PREFIX)
}

function timeOf(value) {
  return value ? Date.parse(value) : Number.NaN
}

function sameOccurrence(a, b) {
  if (a.kind !== b.kind || a.target !== b.target) return false
  const delta = Math.abs(timeOf(a.startsAt) - timeOf(b.startsAt))
  return Number.isFinite(delta) && delta <= MATCH_WINDOW_MS
}

function inWindow(event, kinds, nowMs, horizonDays) {
  return (
    kinds.has(event.kind) &&
    timeOf(event.startsAt) <= nowMs + horizonDays * 86_400_000 &&
    timeOf(event.endsAt) >= nowMs
  )
}

function fromSource(raw, now) {
  const startsAt = new Date(raw.starts_at).toISOString()
  const endsAt = new Date(raw.ends_at ?? raw.starts_at).toISOString()
  return {
    id: `${GENERATED_WORLDWIDE_EVENT_PREFIX}${raw.kind}-${raw.target}-${startsAt.slice(0, 10)}`,
    kind: raw.kind,
    target: raw.target,
    title: raw.title,
    description: raw.description,
    ...(raw.content ? { content: raw.content } : {}),
    ...(raw.image_url ? { imageUrl: raw.image_url } : {}),
    ...(raw.image_credit ? { imageCredit: raw.image_credit } : {}),
    startsAt,
    endsAt,
    updatedAt: now.toISOString(),
  }
}

// Runs the astronomy scan once. The caller keeps the result and re-merges it
// with the catalogue when new rows arrive, so the ephemeris work does not
// repeat on every catalogue update.
export async function computeWorldwideSources({ now = new Date() } = {}) {
  const [eclipses, showers, moonPhases, planets, conjunctions] = await Promise.allSettled([
    fetchEclipseEvents({ now, windowDays: FLAGSHIP_HORIZON_DAYS }),
    fetchMeteorShowerEvents({ now, windowDays: FLAGSHIP_HORIZON_DAYS }),
    fetchMoonPhaseEvents({ now, windowDays: OTHER_HORIZON_DAYS }),
    fetchPlanetEvents({ now, windowDays: OTHER_HORIZON_DAYS }),
    fetchConjunctionEvents({ now, windowDays: OTHER_HORIZON_DAYS }),
  ])
  const values = (result) => (result.status === 'fulfilled' ? result.value : [])
  const generatedAt = now.getTime()
  const flagships = [...values(eclipses), ...values(showers)]
    .map((raw) => fromSource(raw, now))
    .filter((event) => inWindow(event, FLAGSHIP_KINDS, generatedAt, FLAGSHIP_HORIZON_DAYS))
  const other = [...values(moonPhases), ...values(planets), ...values(conjunctions)]
    .map((raw) => fromSource(raw, now))
    .filter((event) => inWindow(event, WORLDWIDE_OTHER_KINDS, generatedAt, OTHER_HORIZON_DAYS))
  return { generatedAt, flagships, other }
}

function mergeOccurrences({ catalogue, generated, kinds, nowMs, horizonDays }) {
  // Catalogue rows win over a freshly computed copy of the same occurrence,
  // so a curated title, description and image are never replaced.
  const merged = catalogue.filter((event) => inWindow(event, kinds, nowMs, horizonDays))
  for (const event of generated) {
    if (!inWindow(event, kinds, nowMs, horizonDays)) continue
    if (merged.some((existing) => sameOccurrence(existing, event))) continue
    merged.push(event)
  }
  return merged.sort((a, b) => timeOf(a.startsAt) - timeOf(b.startsAt))
}

export function mergeWorldwideEvents(sources, catalogue = []) {
  const nowMs = Number.isFinite(sources?.generatedAt) ? sources.generatedAt : Date.now()
  return {
    flagships: mergeOccurrences({
      catalogue,
      generated: sources?.flagships ?? [],
      kinds: FLAGSHIP_KINDS,
      nowMs,
      horizonDays: FLAGSHIP_HORIZON_DAYS,
    }),
    other: mergeOccurrences({
      catalogue,
      generated: sources?.other ?? [],
      kinds: WORLDWIDE_OTHER_KINDS,
      nowMs,
      horizonDays: OTHER_HORIZON_DAYS,
    }),
  }
}

export async function buildWorldwideFlagships({ now = new Date(), catalogue = [] } = {}) {
  const sources = await computeWorldwideSources({ now })
  return mergeWorldwideEvents(sources, catalogue)
}
