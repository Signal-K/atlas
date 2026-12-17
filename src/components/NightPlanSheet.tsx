import { useMemo } from 'react'
import { Sheet } from './mobile/Sheet'
import { MobileIcon } from './mobile/MobileIcon'
import type { SkyEvent } from '../lib/db'
import { EQUIPMENT_OPTIONS, matchesEquipment, type Equipment } from '../lib/feedEquipment'
import type { CurrentLocation } from '../lib/currentLocation'
import type { TonightPlan } from '../lib/tonightTargets'
import { categoryForKind } from '../lib/eventCategories'
import { canonicalTargetKey, mergePlanEvents } from '../lib/tonightEvents'

function clock(value: string, timeZone?: string): string {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  })
}

export function NightPlanSheet({
  open,
  onClose,
  city,
  equipment,
  plan,
  loading,
  events,
  saved,
  pending,
  onToggleSave,
  onOpenEvent,
  onViewPlan,
  onLog,
  onEquipmentChange,
}: {
  open: boolean
  onClose: () => void
  city: CurrentLocation
  equipment: Equipment
  plan: TonightPlan | null
  loading: boolean
  events: readonly SkyEvent[]
  saved: ReadonlySet<string>
  pending: string | null
  onToggleSave: (event: SkyEvent) => void
  onOpenEvent: (event: SkyEvent) => void
  onViewPlan: () => void
  onLog: (targetName?: string) => void
  onEquipmentChange: (equipment: Equipment) => void
}) {
  const suggestions = useMemo(() => {
    const merged = mergePlanEvents(events, plan).filter((event) => matchesEquipment(event.kind, equipment))
    const ranked = plan
      ? plan.targets.map((target) => merged.find((event) => event.id === target.eventId)).filter((event): event is SkyEvent => Boolean(event))
      : []
    const rest = merged
      .filter((event) => event.endsAt && new Date(event.endsAt).getTime() >= Date.now())
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    const seen = new Set<string>()
    const result: SkyEvent[] = []
    for (const event of [...ranked, ...rest]) {
      const key = canonicalTargetKey(event.title)
      if (seen.has(key)) continue
      seen.add(key)
      result.push(event)
      if (result.length >= 5) break
    }
    return result
  }, [events, plan, equipment])

  const savedSuggestion = suggestions.find((event) => saved.has(event.id))
  const savedCount = [...saved].length

  return (
    <Sheet open={open} title="Plan tonight" onClose={onClose}>
      <div className="plan-sheet">
        {loading && !plan ? (
          <div className="plan-sheet-loading" role="status">
            <span className="star-spinner" aria-hidden="true">✦</span>
            Reading the sky above {city.name}…
          </div>
        ) : (
          <>
            <div className="plan-sheet-summary">
              <div>
                <p className="eyebrow">Your shortlist for {city.name}</p>
                <strong>{savedCount > 0 ? `${savedCount} saved for tonight` : 'Pick a few things to look for'}</strong>
              </div>
              <span className="plan-sheet-gear">{EQUIPMENT_OPTIONS.find(option => option.value === equipment)?.label}</span>
            </div>

            <div className="plan-gear-switch" role="group" aria-label="Tune targets to your gear">
              {EQUIPMENT_OPTIONS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={equipment === option.value}
                  onClick={() => onEquipmentChange(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {suggestions.length > 0 ? (
              <ul className="plan-options">
                {suggestions.map((event, index) => {
                  const isSaved = saved.has(event.id)
                  return (
                    <li className={`plan-option${isSaved ? ' is-saved' : ''}`} key={event.id}>
                      <span className="plan-option-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <div className="plan-option-main">
                        <span className="plan-option-kicker">{categoryForKind(event.kind)?.label ?? 'Tonight’s sky'}</span>
                        <button
                          type="button"
                          className="plan-option-title"
                          onClick={() => {
                            onOpenEvent(event)
                            onClose()
                          }}
                        >
                          {event.title}
                        </button>
                        <span className="plan-option-meta">{clock(event.startsAt, city.timeZone)} · {event.description.split('·')[0].trim().slice(0, 80)}</span>
                      </div>
                      <button
                        type="button"
                        className={`plan-toggle${isSaved ? ' is-saved' : ''}`}
                        aria-pressed={isSaved}
                        aria-label={isSaved ? `Remove ${event.title} from your night plan` : `Add ${event.title} to your night plan`}
                        disabled={pending !== null}
                        onClick={() => onToggleSave(event)}
                      >
                        <MobileIcon name={isSaved ? 'check' : 'plus'} size={15} />
                        <span>{isSaved ? 'Saved' : 'Add'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="plan-sheet-empty">
                No calculated targets are available right now. Check the full night list for scheduled events, or log a night outside anyway.
              </p>
            )}

            <div className="plan-sheet-notes">
              <p><span aria-hidden="true">✦</span> Saved picks stay in your plan on this device and sync when you sign in.</p>
              {!plan?.weatherAvailable && !loading && <p>Weather is unavailable right now, so these suggestions are based on positions only.</p>}
            </div>

            <div className="plan-sheet-actions">
              <button type="button" className="az-btn" onClick={() => { onClose(); onViewPlan() }}>
                View my plan{savedCount > 0 ? ` (${savedCount})` : ''}
              </button>
              <button type="button" className="az-btn az-btn-primary" onClick={() => { onClose(); onLog(savedSuggestion?.title) }}>
                <MobileIcon name="eye" size={17} />
                I’m going outside
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
