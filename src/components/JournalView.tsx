import { useEffect, useMemo, useState } from 'react'
import { db, type ObservationLogEntry, type SkyEvent } from '../lib/db'
import { JOURNAL_RESULTS } from '../lib/journalStore'
import { JournalEntryCard } from './JournalEntryCard'

export interface JournalViewProps {
  entries: ObservationLogEntry[]
  query: string
  pendingId: string | null
  onEdit: (entry: ObservationLogEntry) => void
  onShare: (entry: ObservationLogEntry) => void
  onUnshare: (entry: ObservationLogEntry) => void
  onCopyLink: (entry: ObservationLogEntry) => void
  onOpenEvent: (event: SkyEvent) => void
}

export function JournalView({ entries, query, pendingId, onEdit, onShare, onUnshare, onCopyLink, onOpenEvent }: JournalViewProps) {
  const [resultFilter, setResultFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [privacyFilter, setPrivacyFilter] = useState('')
  const [linkedEvents, setLinkedEvents] = useState<Map<string, SkyEvent>>(() => new Map())

  const eventIds = useMemo(() => [...new Set(entries.flatMap(entry => entry.eventId ? [entry.eventId] : []))], [entries])
  useEffect(() => {
    let active = true
    if (eventIds.length === 0) {
      setLinkedEvents(new Map())
      return () => { active = false }
    }
    void db.skyEvents.bulkGet(eventIds)
      .then(rows => {
        if (!active) return
        const map = new Map<string, SkyEvent>()
        for (const event of rows) if (event) map.set(event.id, event)
        setLinkedEvents(map)
      })
      .catch(() => { if (active) setLinkedEvents(new Map()) })
    return () => { active = false }
  }, [eventIds])

  const tagOptions = useMemo(() => [...new Set(entries.flatMap(entry => entry.tags ?? []))].sort(), [entries])
  const hasFilters = Boolean(resultFilter || tagFilter || privacyFilter)
  const needle = query.trim().toLowerCase()

  const visibleEntries = entries.filter(entry => {
    if (resultFilter && entry.result !== resultFilter) return false
    if (tagFilter && !(entry.tags ?? []).includes(tagFilter)) return false
    if (privacyFilter === 'public' && !entry.isPublic) return false
    if (privacyFilter === 'private' && entry.isPublic) return false
    if (!needle) return true
    return `${entry.targetName ?? ''} ${entry.note ?? ''} ${entry.locationLabel ?? ''} ${(entry.tags ?? []).join(' ')}`.toLowerCase().includes(needle)
  })

  const journalMonths = new Map<string, ObservationLogEntry[]>()
  for (const entry of visibleEntries) {
    const month = new Date(entry.observedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    journalMonths.set(month, [...(journalMonths.get(month) ?? []), entry])
  }

  function clearFilters() {
    setResultFilter('')
    setTagFilter('')
    setPrivacyFilter('')
  }

  return <section className="journal-list" aria-label="Observation history">
    <p className="document-intro">Your observing nights, in order. Photos and past-night check-ins stay with each entry.</p>
    {entries.length > 0 && <div className="journal-filters" role="group" aria-label="Filter journal entries">
      <label>Result
        <select value={resultFilter} onChange={event => setResultFilter(event.target.value)}>
          <option value="">All results</option>
          {JOURNAL_RESULTS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label>Tag
        <select value={tagFilter} onChange={event => setTagFilter(event.target.value)}>
          <option value="">All tags</option>
          {tagOptions.map(tag => <option key={tag} value={tag}>#{tag}</option>)}
        </select>
      </label>
      <label>Sharing
        <select value={privacyFilter} onChange={event => setPrivacyFilter(event.target.value)}>
          <option value="">All entries</option>
          <option value="public">Public</option>
          <option value="private">Private</option>
        </select>
      </label>
      {hasFilters && <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button>}
    </div>}
    {visibleEntries.length === 0
      ? <div className="empty-state">
        <p>{needle ? 'No observations match your search.' : hasFilters ? 'No entries match these filters.' : 'No entries yet. Start with something you noticed tonight.'}</p>
        {hasFilters && <button type="button" className="quiet-button" onClick={clearFilters}>Clear filters</button>}
      </div>
      : [...journalMonths].map(([month, monthEntries]) => <section className="journal-month" key={month}>
        <h2>{month}</h2>
        {monthEntries.map(entry => <JournalEntryCard
          key={entry.id}
          entry={entry}
          linkedEvent={entry.eventId ? linkedEvents.get(entry.eventId) : undefined}
          pending={pendingId === entry.id}
          onEdit={onEdit}
          onShare={onShare}
          onUnshare={onUnshare}
          onCopyLink={onCopyLink}
          onOpenEvent={onOpenEvent}
        />)}
      </section>)}
  </section>
}
