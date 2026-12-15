import type { SkyEvent } from '../lib/db'
import { categoryForKind } from '../lib/eventCategories'
import { eventFeedImage } from '../lib/feedImages'
import { formatEventCopy } from '../lib/eventCopy'
import { FeedCover } from './FeedCover'

// A compact newsletter row: small cover thumbnail, highlighted date, category,
// headline, a one-line summary and actions. The day header above the list
// carries the full date, so the thumbnail stamp stays short.
export function FeedNewsCard({ event, timeZone, saved, pending, relevant = false, onOpen, onToggleSave }: {
  event: SkyEvent
  timeZone: string
  saved: boolean
  pending: boolean
  relevant?: boolean
  onOpen: () => void
  onToggleSave: () => void
}) {
  const startsAt = new Date(event.startsAt)
  const endsAt = new Date(event.endsAt)
  const ongoing = startsAt.getTime() <= Date.now() && endsAt.getTime() >= Date.now()
  const utc = timeZone === 'UTC'
  const clock = startsAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone })
  const endDate = endsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
  const dateStamp = startsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
  // An ongoing multi-day event sits under today's heading, so its stamp must
  // not point back to the day it started.
  const badge = ongoing ? `Until ${endDate}` : dateStamp
  return <article className="feed-suggestion news-card" data-event-id={event.id}>
    <div className="news-cover-wrap">
      <FeedCover image={eventFeedImage(event)} className="news-cover" />
      <time className="news-date-badge" dateTime={ongoing ? (event.endsAt || event.startsAt) : event.startsAt}>{badge}</time>
    </div>
    <div className="news-card-body">
      <div className="feed-suggestion-kicker">
        <span>{categoryForKind(event.kind)?.label ?? 'Sky event'}</span>
        {ongoing
          ? <time className="feed-relevant" dateTime={event.endsAt || event.startsAt}>Happening now</time>
          : <time dateTime={event.startsAt}>{clock}{utc ? ' UTC' : ''}</time>}
        {relevant && <span className="feed-relevant">From your interests</span>}
      </div>
      <h3 className="news-title"><button type="button" className="feed-suggestion-title" onClick={onOpen}>{event.title}</button></h3>
      <p>{formatEventCopy(event.description || 'Viewing details will appear here as they become available.', timeZone)}</p>
      <footer>
        <button type="button" className="text-button" onClick={onOpen}>Details</button>
        <button type="button" className="quiet-button" aria-label={`${saved ? 'Remove' : 'Add'} ${event.title} ${saved ? 'from' : 'to'} calendar`} disabled={pending} onClick={onToggleSave}>{saved ? 'Saved' : 'Add to calendar'}</button>
      </footer>
    </div>
  </article>
}
