import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { db, type AttemptRating, type ObservationLogEntry } from '../lib/db'
import { ATTEMPT_RATINGS, JOURNAL_RESULTS, parseTags, saveJournalEntry, tagsToInput, type JournalResult } from '../lib/journalStore'
import { optimizeObservationPhoto } from '../lib/photoOptimization'
import { useEntryPhotoUrl } from '../lib/useEntryPhotoUrl'
import { trackEvent } from '../lib/analytics'

function toDatetimeLocal(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromDatetimeLocal(value: string, fallbackIso: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? fallbackIso : date.toISOString()
}

export interface JournalEntrySheetProps {
  existing?: ObservationLogEntry | null
  userId: string
  defaultLocationLabel?: string
  onSaved: (entry: ObservationLogEntry) => void
  onCancel: () => void
}

// Rich Journal editor. The top of the form stays as quick as the original
// title + notes form; everything else lives in an expandable details block.
export function JournalEntrySheet({ existing, userId, defaultLocationLabel = '', onSaved, onCancel }: JournalEntrySheetProps) {
  const [title, setTitle] = useState(existing?.targetName ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [observedAt, setObservedAt] = useState(() => toDatetimeLocal(existing?.observedAt ?? new Date().toISOString()))
  const [result, setResult] = useState<JournalResult | ''>(existing?.result ?? '')
  const [attemptRating, setAttemptRating] = useState<AttemptRating | ''>(existing?.attemptRating ?? '')
  const [locationLabel, setLocationLabel] = useState(existing?.locationLabel ?? defaultLocationLabel)
  const [deviceUsed, setDeviceUsed] = useState(existing?.deviceUsed ?? '')
  const [cameraRecipeUsed, setCameraRecipeUsed] = useState(existing?.cameraRecipeUsed ?? '')
  const [conditionSummary, setConditionSummary] = useState(existing?.conditionSummary ?? '')
  const [tagsInput, setTagsInput] = useState(tagsToInput(existing?.tags))
  const [eventId, setEventId] = useState(existing?.eventId ?? '')
  const [newPhoto, setNewPhoto] = useState<Blob | null>(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [eventOptions, setEventOptions] = useState<Array<{ id: string; title: string; startsAt: string }>>([])
  const [linkedTitle, setLinkedTitle] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const previewPhoto = newPhoto ?? (photoRemoved ? undefined : existing?.photo)
  const previewUrl = useEntryPhotoUrl(previewPhoto)

  useEffect(() => {
    let active = true
    void db.skyEvents.orderBy('startsAt').reverse().limit(120).toArray()
      .then(rows => { if (active) setEventOptions(rows.map(row => ({ id: row.id, title: row.title, startsAt: row.startsAt }))) })
      .catch(() => { if (active) setEventOptions([]) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!existing?.eventId) return
    let active = true
    void db.skyEvents.get(existing.eventId)
      .then(event => { if (active) setLinkedTitle(event?.title ?? null) })
      .catch(() => {})
    return () => { active = false }
  }, [existing?.eventId])

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    setPhotoError('')
    setPhotoBusy(true)
    try {
      const optimized = await optimizeObservationPhoto(file)
      setNewPhoto(optimized)
      setPhotoRemoved(false)
    } catch (photoFailure) {
      setPhotoError(photoFailure instanceof Error ? photoFailure.message : 'This photo could not be prepared. Try another image.')
      event.currentTarget.value = ''
    } finally {
      setPhotoBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError('')
    if (!title.trim()) {
      setError('Add what you observed.')
      return
    }
    setSaving(true)
    try {
      const fallbackIso = existing?.observedAt ?? new Date().toISOString()
      const saved = await saveJournalEntry({
        existing: existing ?? undefined,
        userId,
        title,
        note,
        observedAt: fromDatetimeLocal(observedAt, fallbackIso),
        result: result || undefined,
        attemptRating: attemptRating || undefined,
        locationLabel,
        deviceUsed,
        cameraRecipeUsed,
        conditionSummary,
        tags: parseTags(tagsInput),
        eventId: eventId || undefined,
        photo: newPhoto ?? (photoRemoved ? null : undefined),
      })
      trackEvent('Journal entry saved', { has_note: Boolean(note.trim()), has_photo: Boolean(previewPhoto), signed_in: Boolean(userId !== 'local'), is_edit: Boolean(existing) })
      onSaved(saved)
    } catch (saveFailure) {
      setError(saveFailure instanceof Error && saveFailure.message ? saveFailure.message : 'Could not save this entry. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const existingEventMissing = eventId && !eventOptions.some(option => option.id === eventId)

  return <form className="journal-form" onSubmit={event => void submit(event)}>
    <label>What did you observe?<input name="title" required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label>Notes<textarea name="note" rows={6} maxLength={10000} value={note} onChange={event => setNote(event.target.value)} /></label>
    <details className="journal-details" open={Boolean(existing)}>
      <summary>Details, tags and photo</summary>
      <div className="journal-details-grid">
        <label>Date and time<input type="datetime-local" name="observedAt" value={observedAt} onChange={event => setObservedAt(event.target.value)} /></label>
        <label>Result
          <select name="result" value={result} onChange={event => setResult(event.target.value as JournalResult | '')}>
            <option value="">Not recorded</option>
            {JOURNAL_RESULTS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>Viewing quality
          <select name="attemptRating" value={attemptRating} onChange={event => setAttemptRating(event.target.value as AttemptRating | '')}>
            <option value="">Not rated</option>
            {ATTEMPT_RATINGS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>Location<input name="locationLabel" maxLength={200} value={locationLabel} onChange={event => setLocationLabel(event.target.value)} /></label>
        <label>Gear or device<input name="deviceUsed" maxLength={200} placeholder="Naked eye, binoculars, phone…" value={deviceUsed} onChange={event => setDeviceUsed(event.target.value)} /></label>
        <label>Camera recipe<input name="cameraRecipeUsed" maxLength={200} value={cameraRecipeUsed} onChange={event => setCameraRecipeUsed(event.target.value)} /></label>
        <label className="journal-field-wide">Conditions<input name="conditionSummary" maxLength={300} placeholder="Clear, light wind, Bortle 4…" value={conditionSummary} onChange={event => setConditionSummary(event.target.value)} /></label>
        <label className="journal-field-wide">Tags (comma separated)<input name="tags" maxLength={200} placeholder="moon, wide-field, first-try" value={tagsInput} onChange={event => setTagsInput(event.target.value)} /></label>
        <label className="journal-field-wide">Linked event
          <select name="eventId" value={eventId} onChange={event => setEventId(event.target.value)}>
            <option value="">No linked event</option>
            {existingEventMissing && <option value={eventId}>{linkedTitle ?? 'Current linked event'}</option>}
            {eventOptions.map(option => <option key={option.id} value={option.id}>{option.title} · {new Date(option.startsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</option>)}
          </select>
        </label>
      </div>
      <div className="journal-photo-field">
        <span className="journal-field-label">Photo</span>
        {previewUrl && <img className="journal-photo-preview" src={previewUrl} alt="Photo preview for this entry" />}
        <div className="journal-photo-controls">
          <label className="quiet-button journal-photo-choose">{photoBusy ? 'Preparing photo…' : previewPhoto ? 'Replace photo' : 'Add photo'}<input type="file" accept="image/*" onChange={event => void choosePhoto(event)} disabled={photoBusy} /></label>
          {previewPhoto && <button type="button" className="text-button" onClick={() => { setNewPhoto(null); setPhotoRemoved(true); setPhotoError('') }}>Remove photo</button>}
        </div>
        {photoError && <p className="journal-field-error" role="alert">{photoError}</p>}
      </div>
    </details>
    <p className="field-note">Entries are private by default. After saving, use Share public link on the entry to publish a public card.</p>
    {error && <p className="journal-field-error" role="alert">{error}</p>}
    <div className="journal-form-actions">
      <button type="submit" className="quiet-button" disabled={saving || photoBusy || !title.trim()}>{saving ? 'Saving…' : 'Save entry'}</button>
      <button type="button" className="text-button" onClick={onCancel} disabled={saving}>Cancel</button>
    </div>
  </form>
}
