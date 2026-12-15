import { db, type AttemptRating, type ObservationLogEntry } from './db'
import { pb } from './pocketbase'
import { pushObservation, updateObservationRemote } from './sync'
import { enqueueObservationRetry, enqueueObservationUpdate } from './syncQueue'
import { syncXpLedgerSoon } from './xpLedger'

export type JournalResult = NonNullable<ObservationLogEntry['result']>

export const JOURNAL_RESULTS: ReadonlyArray<{ value: JournalResult; label: string }> = [
  { value: 'saw', label: 'Saw it' },
  { value: 'partial', label: 'Saw part of it' },
  { value: 'missed', label: 'Missed it' },
  { value: 'clouded', label: 'Clouded out' },
  { value: 'photographed', label: 'Photographed it' },
]

export const ATTEMPT_RATINGS: ReadonlyArray<{ value: AttemptRating; label: string }> = [
  { value: 'poor', label: 'Poor' },
  { value: 'ok', label: 'OK' },
  { value: 'good', label: 'Good' },
  { value: 'great', label: 'Great' },
]

export function resultLabel(value?: string): string | null {
  return JOURNAL_RESULTS.find(result => result.value === value)?.label ?? null
}

export function ratingLabel(value?: AttemptRating): string | null {
  return ATTEMPT_RATINGS.find(rating => rating.value === value)?.label ?? null
}

// Comma-separated input becomes a short, deduplicated, lowercase tag list.
// Long or empty fragments are dropped instead of failing the whole save.
export function parseTags(input: string): string[] {
  const seen = new Set<string>()
  for (const raw of input.split(',')) {
    const tag = raw.trim().replace(/^#/, '').toLowerCase()
    if (!tag || tag.length > 24 || seen.has(tag)) continue
    seen.add(tag)
    if (seen.size === 12) break
  }
  return [...seen]
}

export function tagsToInput(tags?: string[]): string {
  return (tags ?? []).join(', ')
}

export interface JournalEntryInput {
  existing?: ObservationLogEntry
  userId: string
  title: string
  note: string
  observedAt: string
  result?: JournalResult
  attemptRating?: AttemptRating
  locationLabel?: string
  deviceUsed?: string
  cameraRecipeUsed?: string
  conditionSummary?: string
  tags: string[]
  eventId?: string
  // undefined keeps an existing photo; null removes it; a Blob replaces it.
  photo?: Blob | null
}

// Save the entry locally first (offline-safe), then push a create or a known-
// fields-only update. A failed push leaves the local entry intact and queues a
// retry; Journal-only fields (result, tags) are never sent to PocketBase.
export async function saveJournalEntry(input: JournalEntryInput): Promise<ObservationLogEntry> {
  const title = input.title.trim()
  if (!title) throw new Error('Add what you observed.')

  const existing = input.existing
  const entry: ObservationLogEntry = existing
    ? { ...existing }
    : { id: crypto.randomUUID(), userId: input.userId, observedAt: input.observedAt || new Date().toISOString() }

  // Clear optional fields on an edit so removing a value in the form also
  // removes it from the saved entry.
  delete entry.result
  delete entry.attemptRating
  delete entry.locationLabel
  delete entry.deviceUsed
  delete entry.cameraRecipeUsed
  delete entry.conditionSummary
  delete entry.tags
  delete entry.eventId

  entry.observedAt = input.observedAt || new Date().toISOString()
  entry.targetName = title
  entry.note = input.note.trim()
  if (input.result) entry.result = input.result
  if (input.attemptRating) entry.attemptRating = input.attemptRating
  if (input.locationLabel?.trim()) entry.locationLabel = input.locationLabel.trim()
  if (input.deviceUsed?.trim()) entry.deviceUsed = input.deviceUsed.trim()
  if (input.cameraRecipeUsed?.trim()) entry.cameraRecipeUsed = input.cameraRecipeUsed.trim()
  if (input.conditionSummary?.trim()) entry.conditionSummary = input.conditionSummary.trim()
  if (input.tags.length > 0) entry.tags = input.tags
  if (input.eventId) entry.eventId = input.eventId

  const photoChanged = existing
    ? input.photo === null || input.photo instanceof Blob
    : input.photo instanceof Blob
  if (input.photo === null) {
    delete entry.photo
    delete entry.photoR2Key
    delete entry.photoR2Size
  } else if (input.photo instanceof Blob) {
    entry.photo = input.photo
    delete entry.photoR2Key
    delete entry.photoR2Size
  }

  await db.observations.put(entry)

  let saved = entry
  if (pb.authStore.isValid && entry.userId === pb.authStore.record?.id) {
    if (entry.remoteId) {
      const updated = await updateObservationRemote(entry, { photoChanged })
      if (updated) saved = (await db.observations.get(entry.id)) ?? entry
      else await enqueueObservationUpdate(entry.id, entry.userId, photoChanged)
    } else {
      let remoteId: string | null = null
      try {
        remoteId = await pushObservation(entry)
      } catch {
        remoteId = null
      }
      if (remoteId) saved = (await db.observations.get(entry.id)) ?? entry
      else await enqueueObservationRetry(entry.id)
    }
  }

  void syncXpLedgerSoon()
  return saved
}
