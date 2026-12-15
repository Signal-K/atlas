import { useEntryPhotoUrl } from '../lib/useEntryPhotoUrl'
import type { ObservationLogEntry, SkyEvent } from '../lib/db'
import { ratingLabel, resultLabel } from '../lib/journalStore'

export interface JournalEntryCardProps {
  entry: ObservationLogEntry
  linkedEvent?: SkyEvent
  pending?: boolean
  onEdit: (entry: ObservationLogEntry) => void
  onShare: (entry: ObservationLogEntry) => void
  onUnshare: (entry: ObservationLogEntry) => void
  onCopyLink: (entry: ObservationLogEntry) => void
  onOpenEvent: (event: SkyEvent) => void
}

export function JournalEntryCard({ entry, linkedEvent, pending, onEdit, onShare, onUnshare, onCopyLink, onOpenEvent }: JournalEntryCardProps) {
  const photoUrl = useEntryPhotoUrl(entry.photo)
  const result = resultLabel(entry.result)
  const rating = ratingLabel(entry.attemptRating)
  const details = [
    entry.locationLabel,
    entry.conditionSummary,
    entry.deviceUsed,
    entry.cameraRecipeUsed ? `Recipe: ${entry.cameraRecipeUsed}` : null,
  ].filter((value): value is string => Boolean(value))

  return <article className="journal-entry" data-component="journal-entry-card">
    <header className="journal-entry-head">
      <div>
        <time dateTime={entry.observedAt}>{new Date(entry.observedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
        {entry.checkInKind === 'past' && <small className="journal-entry-kind">Past night</small>}
      </div>
      <div className="journal-entry-badges">
        {result && <span className={`journal-result journal-result-${entry.result}`}>{result}</span>}
        {rating && <span className="journal-rating">Rated {rating}</span>}
        {entry.isPublic && <span className="journal-public-badge">Public link</span>}
      </div>
    </header>
    <h2>{entry.targetName || 'An observing night'}</h2>
    {photoUrl && <img className="journal-entry-photo" src={photoUrl} alt={entry.targetName ? `Photo of ${entry.targetName}` : 'Photo attached to this journal entry'} loading="lazy" />}
    {entry.note && <p className="journal-entry-note">{entry.note}</p>}
    {entry.tags && entry.tags.length > 0 && <ul className="journal-tags" aria-label="Tags">{entry.tags.map(tag => <li key={tag}>#{tag}</li>)}</ul>}
    {details.length > 0 && <p className="journal-entry-details">{details.join(' · ')}</p>}
    {linkedEvent
      ? <button type="button" className="text-button journal-linked-event" onClick={() => onOpenEvent(linkedEvent)}>Linked event: {linkedEvent.title}</button>
      : entry.eventId && <small>Linked sky event</small>}
    {entry.reviewStatus === 'unsent' && <small className="journal-review-status">Waiting to send for review</small>}
    {entry.reviewStatus === 'pending' && <small className="journal-review-status">Awaiting review</small>}
    <footer className="journal-entry-actions">
      <button type="button" className="text-button" onClick={() => onEdit(entry)}>Edit</button>
      {entry.isPublic && entry.remoteId
        ? <>
          <button type="button" className="text-button" disabled={pending} onClick={() => onCopyLink(entry)}>Copy public link</button>
          <button type="button" className="quiet-button" disabled={pending} onClick={() => onUnshare(entry)}>{pending ? 'Saving…' : 'Make private'}</button>
        </>
        : <button type="button" className="quiet-button" disabled={pending} onClick={() => onShare(entry)}>{pending ? 'Sharing…' : entry.remoteId ? 'Share public link' : 'Save & share public link'}</button>}
    </footer>
  </article>
}
