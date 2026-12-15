import { useMemo, useState } from 'react'
import { categoryForKind } from '../lib/eventCategories'
import { buildDeepSkyTonight } from '../lib/deepSkyTonight'
import { buildDailyObservingTargets } from '../lib/visiblePlanets'
import type { CurrentLocation } from '../lib/currentLocation'
import type { SkyEvent } from '../lib/db'
import type { Equipment } from '../lib/feedEquipment'
import { eventFeedImage } from '../lib/feedImages'
import { formatEventCopy } from '../lib/eventCopy'
import { FeedCover } from './FeedCover'

interface Props {
  city: CurrentLocation
  equipment: Equipment
  featuredTarget: SkyEvent | null
  preferredValues: string[]
  query: string
  saved: Set<string>
  pending: string | null
  onOpen: (event: SkyEvent) => void
  onToggleSave: (event: SkyEvent) => void
}

function canonical(value: string): string {
  return value.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
}

function interestMatch(event: SkyEvent, preferredValues: string[]): boolean {
  const category = categoryForKind(event.kind)?.id
  return preferredValues.includes(event.kind) || preferredValues.includes(event.target) || Boolean(category && preferredValues.includes(category))
}

function makeMoreEvents(city: CurrentLocation, equipment: Equipment, featuredTarget: SkyEvent | null): SkyEvent[] {
  const now = new Date()
  const [year, month, date] = new Intl.DateTimeFormat('en-CA', { timeZone: city.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).split('-').map(Number)
  const noon = new Date(Date.UTC(year, month - 1, date, 12))
  const generated = buildDailyObservingTargets(noon, 1, city.lat, city.lon, city.timeZone)
  // The web filter has three tiers; the deep-sky planner keeps its finer
  // small/large scope profiles, so telescope maps to its standard small scope.
  const deepSkyGear = equipment === 'telescope' ? 'small' : equipment
  const deepSky = buildDeepSkyTonight({ now, lat: city.lat, lon: city.lon, timeZone: city.timeZone, gear: deepSkyGear }).picks.map(pick => ({
    id: `deep-sky-${pick.id}-${deepSkyGear}`,
    kind: equipment === 'eye' || equipment === 'binoculars' ? 'deep_sky' : 'telescope_target',
    target: pick.id,
    title: pick.name,
    description: `${pick.type} · best around ${new Date(pick.bestAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: city.timeZone })} · ${pick.direction}.`,
    content: `${pick.name}: ${pick.type}, magnitude ${pick.magnitude}. Best around ${new Date(pick.bestAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: city.timeZone })}, ${pick.direction}. ${pick.howTo}`,
    startsAt: pick.bestAt,
    endsAt: new Date(new Date(pick.bestAt).getTime() + 3 * 60 * 60_000).toISOString(),
    updatedAt: now.toISOString(),
  } satisfies SkyEvent))

  const candidates = [...generated, ...deepSky]
    .filter(event => event.id !== featuredTarget?.id && event.target !== featuredTarget?.target)
  const seen = new Set<string>()
  return candidates.filter(event => {
    const keys = [event.target, event.title].map(canonical).filter(Boolean)
    if (keys.some(key => seen.has(key))) return false
    keys.forEach(key => seen.add(key))
    return true
  })
}

export function FeedMoreTonight(props: Props) {
  const { city, equipment, featuredTarget, preferredValues, query, saved, pending, onOpen, onToggleSave } = props
  const [showAll, setShowAll] = useState(false)
  const candidates = useMemo(() => makeMoreEvents(city, equipment, featuredTarget), [city, equipment, featuredTarget])
  const items = useMemo(() => candidates
    .filter(event => `${event.title} ${event.description} ${event.target}`.toLowerCase().includes(query.toLowerCase()))
    .map(event => ({ event, relevant: interestMatch(event, preferredValues) }))
    .sort((a, b) => Number(b.relevant) - Number(a.relevant)), [candidates, preferredValues, query])
  const visible = showAll ? items : items.slice(0, 3)

  return <section className="feed-more-results" aria-label="Additional targets and events">
    {visible.map(({ event, relevant }) => {
      const startsAt = new Date(event.startsAt)
      return <article className="feed-suggestion news-card" key={`${event.id}:${event.startsAt}`}>
        <div className="news-cover-wrap">
          <FeedCover image={eventFeedImage(event)} className="news-cover" />
          <time className="news-date-badge" dateTime={event.startsAt}>{startsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: city.timeZone })}</time>
        </div>
        <div className="news-card-body">
          <div className="feed-suggestion-kicker">
            <span>{categoryForKind(event.kind)?.label ?? 'Tonight’s sky'}</span>
            <time dateTime={event.startsAt}>{startsAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: city.timeZone })}</time>
            {relevant && <span className="feed-relevant">From your interests</span>}
          </div>
          <h3 className="news-title"><button type="button" className="feed-suggestion-title" onClick={() => onOpen(event)}>{event.title}</button></h3>
          <p>{formatEventCopy(event.description, city.timeZone ?? 'UTC')}</p>
          <footer>
            <button type="button" className="text-button" onClick={() => onOpen(event)}>Details</button>
            <button type="button" className="quiet-button" aria-label={`${saved.has(event.id) ? 'Remove' : 'Add'} ${event.title} ${saved.has(event.id) ? 'from' : 'to'} calendar`} disabled={pending !== null} onClick={() => onToggleSave(event)}>{saved.has(event.id) ? 'Saved' : 'Add to calendar'}</button>
          </footer>
        </div>
      </article>
    })}
    {items.length === 0 && <p className="empty-state">No additional targets or events match this gear and search.</p>}
    {items.length > 3 && <button type="button" className="feed-more-toggle" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer' : `Show ${items.length - visible.length} more`}</button>}
  </section>
}
