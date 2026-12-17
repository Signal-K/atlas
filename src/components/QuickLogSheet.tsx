import { useEffect, useState } from 'react'
import { Sheet } from './mobile/Sheet'
import { MobileIcon } from './mobile/MobileIcon'
import type { AttemptRating, ObservationLogEntry } from '../lib/db'
import type { CurrentLocation } from '../lib/currentLocation'

export interface QuickLogInput {
  targetName: string
  note: string
  rating: AttemptRating
}

const RATINGS: { value: AttemptRating; label: string; hint: string }[] = [
  { value: 'great', label: 'Great night', hint: 'A night to remember' },
  { value: 'good', label: 'Good night', hint: 'Worth the coat' },
  { value: 'ok', label: 'Quick look', hint: 'A few minutes under the sky' },
  { value: 'poor', label: 'Clouded out', hint: 'Still counts — you showed up' },
]

export function QuickLogSheet({
  open,
  onClose,
  city,
  target,
  loggedToday = false,
  recentEntry,
  onSave,
}: {
  open: boolean
  onClose: () => void
  city: CurrentLocation
  target?: string | null
  loggedToday?: boolean
  recentEntry?: ObservationLogEntry | null
  onSave: (input: QuickLogInput) => Promise<void> | void
}) {
  const [targetName, setTargetName] = useState('')
  const [note, setNote] = useState('')
  const [rating, setRating] = useState<AttemptRating>('good')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setTargetName(target ?? '')
    setNote('')
    setRating('good')
    setSaving(false)
    setError('')
  }, [open, target])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await onSave({ targetName: targetName.trim(), note: note.trim(), rating })
    } catch {
      setError('Could not save this night. Your note is still here — try again.')
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} title={target ? `Log ${target}` : 'Log tonight’s sky'} onClose={onClose}>
      <form className="quick-log-form" onSubmit={(event) => void submit(event)}>
        <div className="quick-log-intro">
          <span className="quick-log-icon" aria-hidden="true"><MobileIcon name="sparkle" size={20} /></span>
          <div>
            <strong>{loggedToday ? 'Another sighting tonight' : 'You went outside. That counts.'}</strong>
            <p>
              {loggedToday
                ? 'Extra sightings add detail to tonight. They do not add a second night to your week.'
                : 'One tap saves the night to your Journal and starts or extends your weekly rhythm.'}
            </p>
          </div>
        </div>

        <fieldset className="quick-log-ratings">
          <legend>How did it go?</legend>
          <div className="quick-log-rating-grid">
            {RATINGS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`quick-log-rating${rating === option.value ? ' is-active' : ''}`}
                aria-pressed={rating === option.value}
                onClick={() => setRating(option.value)}
              >
                <strong>{option.label}</strong>
                <span>{option.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="quick-log-field">
          <span>What did you see?</span>
          <input
            type="text"
            value={targetName}
            maxLength={160}
            placeholder="A bright star, the Moon, or just the sky"
            onChange={(event) => setTargetName(event.target.value)}
          />
        </label>

        <label className="quick-log-field">
          <span>One thing to remember <small>optional</small></span>
          <textarea
            rows={3}
            value={note}
            maxLength={2000}
            placeholder="What surprised you? What would you look for next time?"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        <p className="quick-log-place">
          <MobileIcon name="pin" size={15} />
          <span>Saved at {city.name}</span>
        </p>

        {recentEntry && (
          <p className="quick-log-last">
            Last logged: {recentEntry.targetName || 'A night outside'}
            {recentEntry.attemptRating ? ` · ${RATINGS.find((item) => item.value === recentEntry.attemptRating)?.label}` : ''}
          </p>
        )}

        {error && <p className="quick-log-error" role="alert">{error}</p>}

        <button type="submit" className="az-btn az-btn-primary az-btn-block quick-log-submit" disabled={saving}>
          {saving ? 'Saving…' : loggedToday ? 'Save another sighting' : 'Save night outside'}
        </button>
      </form>
    </Sheet>
  )
}
