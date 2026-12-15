import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { CurrentLocation } from '../lib/currentLocation'
import type { SkyEvent } from '../lib/db'
import { categoryForKind } from '../lib/eventCategories'
import { eventFeedImage } from '../lib/feedImages'
import { formatEventCopy } from '../lib/eventCopy'
import { groupFeedEvents } from '../lib/feedNewsletter'
import { moonIlluminationPctAt, moonPhaseNameAt } from '../lib/moonPhase'
import { isFlagshipKind } from '../lib/worldwideFlagships.mjs'
import { MeteorShowerFeedCard } from './MeteorShowers'
import { SkyNavigationGuide } from './SkyNavigationGuide'
import { FeedCover } from './FeedCover'
import { FeedDayHeader } from './FeedDayHeader'

const INITIAL_VISIBLE = 4

const EXPLORE_LINKS = [
  { to: '/app/dictionary', kicker: 'Browse', title: 'Sky Dictionary', body: 'Find stars, clusters, galaxies and nebulae. Save targets to your feed for later.' },
  { to: '/app/events', kicker: 'Browse', title: 'Collections', body: 'Browse moon, planet, meteor, aurora and deep-sky collections.' },
  { to: '/app/skills', kicker: 'Learn', title: 'Skills tree', body: 'Short lessons and a path to build your observing skills. No location needed.' },
  { to: '/app/journal', kicker: 'Log', title: 'Journal', body: 'Keep a private log of nights outside. Sign in to sync it across devices.' },
]

// Worldwide dates are shown in UTC so they never depend on a guessed city.
// The cover badge carries the date, so the card time stays short: a clock
// time for single-instant events and a UTC note for multi-day windows.
function formatUtcWhen(event: SkyEvent): string {
  const start = new Date(event.startsAt)
  const end = new Date(event.endsAt)
  if (event.kind === 'meteor_shower' && end.getTime() - start.getTime() > 24 * 3_600_000) return 'Dates in UTC'
  const clock = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  return `${clock} UTC`
}

/** Short highlighted date printed on the cover, e.g. "Feb 6, 2027" or "Dec 12–16". */
function coverDateBadge(event: SkyEvent): string {
  const start = new Date(event.startsAt)
  const end = new Date(event.endsAt)
  const startLabel = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  if (event.kind === 'meteor_shower' && end.getTime() - start.getTime() > 24 * 3_600_000) {
    const sameMonth = start.getUTCMonth() === end.getUTCMonth() && start.getUTCFullYear() === end.getUTCFullYear()
    const endLabel = end.toLocaleDateString('en-US', sameMonth ? { day: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' })
    return sameMonth ? `${startLabel}–${endLabel}` : `${startLabel} – ${endLabel}`
  }
  return start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

function WorldwideEventCard({ event, saved, pending, onOpen, onToggleSave }: {
  event: SkyEvent
  saved: boolean
  pending: boolean
  onOpen: () => void
  onToggleSave: () => void
}) {
  const flagship = isFlagshipKind(event.kind)
  const startsAt = new Date(event.startsAt).getTime()
  const endsAt = new Date(event.endsAt).getTime()
  const now = Date.now()
  const ongoing = startsAt <= now && endsAt >= now
  return <article className={`feed-suggestion news-card worldwide-event${flagship ? ' worldwide-event-flagship' : ''}`}>
    <div className="news-cover-wrap">
      <FeedCover image={eventFeedImage(event)} className="news-cover worldwide-cover" />
      <time className="news-date-badge" dateTime={event.startsAt}>{coverDateBadge(event)}</time>
    </div>
    <div className="news-card-body">
      <div className="feed-suggestion-kicker">
        <span>{categoryForKind(event.kind)?.label ?? 'Sky event'}</span>
        {flagship && <span className="worldwide-flag">Flagship</span>}
        {ongoing && <span className="feed-relevant">Happening now</span>}
        <time dateTime={event.startsAt}>{formatUtcWhen(event)}</time>
      </div>
      <h3 className="news-title"><button type="button" className="feed-suggestion-title" onClick={onOpen}>{event.title}</button></h3>
      <p>{formatEventCopy(event.description || 'Viewing details will appear here as they become available.', 'UTC')}</p>
      <footer>
        <button type="button" className="text-button" onClick={onOpen}>Details</button>
        <button type="button" className="quiet-button" aria-label={`${saved ? 'Remove' : 'Add'} ${event.title} ${saved ? 'from' : 'to'} calendar`} disabled={pending} onClick={onToggleSave}>{saved ? 'Saved' : 'Add to calendar'}</button>
      </footer>
    </div>
  </article>
}

export function WorldwideFeed({ city, flagships, other, ready, query, saved, pending, entitled, onOpen, onToggleSave, onOpenShower, onChooseLocation }: {
  city: CurrentLocation
  flagships: SkyEvent[]
  other: SkyEvent[]
  ready: boolean
  query: string
  saved: Set<string>
  pending: string | null
  entitled: boolean
  onOpen: (event: SkyEvent) => void
  onToggleSave: (event: SkyEvent) => void
  onOpenShower: (id: string) => void
  onChooseLocation: () => void
}) {
  const [showAllFlagships, setShowAllFlagships] = useState(false)
  const [showAllOther, setShowAllOther] = useState(false)
  const moonDate = new Date()
  const moon = { name: moonPhaseNameAt(moonDate), pct: Math.round(moonIlluminationPctAt(moonDate)) }

  const search = query.trim().toLowerCase()
  const matches = (event: SkyEvent) => !search || `${event.title} ${event.description}`.toLowerCase().includes(search)
  const flagshipMatches = flagships.filter(matches)
  const flagshipVisible = search || showAllFlagships ? flagshipMatches : flagshipMatches.slice(0, INITIAL_VISIBLE)
  const otherMatches = other.filter(matches)
  const otherVisible = search || showAllOther ? otherMatches : otherMatches.slice(0, INITIAL_VISIBLE)
  // A search that matches only moon/planet events must not also claim that
  // no flagship events match, so the flagship section steps aside.
  const showFlagshipSection = !search || flagshipMatches.length > 0 || otherMatches.length === 0
  const otherDays = groupFeedEvents(otherVisible, 'UTC', moonDate)
  const card = (event: SkyEvent) => <WorldwideEventCard
    key={event.id}
    event={event}
    saved={saved.has(event.id)}
    pending={pending === event.id}
    onOpen={() => onOpen(event)}
    onToggleSave={() => onToggleSave(event)}
  />

  return <div className="worldwide-feed">
    {showFlagshipSection && <section className="worldwide-section" aria-labelledby="worldwide-flagships-heading">
      <div className="worldwide-head">
        <span className="data-label">Worldwide calendar</span>
        <h2 id="worldwide-flagships-heading">Flagship events, worldwide</h2>
        <p>Eclipses and meteor showers for the next year. Dates use UTC and apply worldwide. Set a location to see local times and viewing steps.</p>
      </div>
      {!ready ? <p className="empty-state" role="status">Loading worldwide events…</p>
        : flagshipVisible.length ? <div className="feed-more-results worldwide-results">{flagshipVisible.map(card)}</div>
          : <p className="empty-state">{search ? `No worldwide events match “${query.trim()}”.` : 'No flagship events are listed for the next year.'}</p>}
      {flagshipMatches.length > INITIAL_VISIBLE && !search && <button type="button" className="feed-more-toggle" aria-expanded={showAllFlagships} onClick={() => setShowAllFlagships(value => !value)}>{showAllFlagships ? 'Show fewer flagship events' : `Show all ${flagshipMatches.length} flagship events`}</button>}
      {ready && !entitled && <p className="worldwide-note worldwide-sky-pass">Preview: this calendar covers the next year. <Link to="/app/settings">Sky Pass</Link> opens a full year of events for your own location.</p>}
    </section>}

    <MeteorShowerFeedCard place={city} onOpen={onOpenShower} />

    {otherMatches.length > 0 && <section className="worldwide-section" aria-labelledby="worldwide-other-heading">
      <div className="worldwide-head">
        <span className="data-label">Next 60 days</span>
        <h2 id="worldwide-other-heading">Also coming up worldwide</h2>
        <p>Moon phases, planetary events and conjunctions. Times use UTC. Whether you can see an event depends on where you are.</p>
      </div>
      {otherDays.map(day => <div className="worldwide-day" key={day.key}>
        <FeedDayHeader info={day} timeZone="UTC" small headingLevel={3} />
        <div className="feed-more-results worldwide-results">{day.events.map(card)}</div>
      </div>)}
      {otherMatches.length > INITIAL_VISIBLE && !search && <button type="button" className="feed-more-toggle" aria-expanded={showAllOther} onClick={() => setShowAllOther(value => !value)}>{showAllOther ? 'Show fewer events' : `Show all ${otherMatches.length} events`}</button>}
    </section>}

    <section className="moon-now" aria-label="Moon now">
      <FeedCover image={eventFeedImage({ kind: 'moon_phase', target: 'moon', title: moon.name })} className="moon-now-image" />
      <div className="moon-now-text">
        <span className="data-label">Moon now</span>
        <span className="moon-now-head"><strong>{moon.name}</strong><span>{moon.pct}% illuminated</span></span>
        <span className="moon-now-note">The Moon’s phase is the same worldwide.</span>
      </div>
    </section>

    <section className="worldwide-section explore-atlas" aria-labelledby="explore-atlas-heading">
      <div className="worldwide-head">
        <span className="data-label">No location needed</span>
        <h2 id="explore-atlas-heading">Explore Atlas</h2>
        <p>These parts of Atlas work before you choose a place.</p>
      </div>
      <div className="explore-grid">
        {EXPLORE_LINKS.map(item => <Link key={item.to} to={item.to} className="explore-tile">
          <span className="data-label">{item.kicker}</span>
          <strong>{item.title}</strong>
          <p>{item.body}</p>
        </Link>)}
      </div>
      <div className="worldwide-guide"><SkyNavigationGuide /></div>
      <p className="worldwide-note">Want a plan for your own sky? <button type="button" className="text-button" onClick={onChooseLocation}>Choose a location</button> to see visible targets, dark hours, weather and viewing steps.</p>
    </section>
    <p className="feed-photo-credits">Photography from Wikimedia Commons and NASA. <a href="/feed/CREDITS.md" target="_blank" rel="noreferrer">Photo credits and licenses</a></p>
  </div>
}
