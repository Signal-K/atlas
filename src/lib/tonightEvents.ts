import type { SkyEvent } from './db'
import type { TonightPlan, TonightTarget } from './tonightTargets'

const TARGET_WINDOW_HOURS = 3

/** Loose title/target key used to remove duplicate rows from tonight's lists. */
export function canonicalTargetKey(value: string): string {
  return value.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
}

/**
 * Give a calculated tonight target the same shape as a synced sky event, so
 * saving, the plan list, the event sheet and the calendar all handle one type.
 */
export function skyEventForTonightTarget(target: TonightTarget): SkyEvent {
  const startsAt = new Date(target.bestTime)
  const endsAt = new Date(startsAt.getTime() + TARGET_WINDOW_HOURS * 3_600_000)
  const description = [target.reason, target.viewingNote].filter(Boolean).join(' ')
  return {
    id: target.eventId,
    kind: target.kind,
    target: target.eventId,
    title: target.title,
    description,
    content: description,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    updatedAt: startsAt.toISOString(),
  }
}

/**
 * Synced catalogue rows plus tonight's calculated targets. Existing rows win
 * when ids collide, so full descriptions and artwork stay intact.
 */
export function mergePlanEvents(events: readonly SkyEvent[], plan: TonightPlan | null): SkyEvent[] {
  if (!plan) return [...events]
  const byId = new Map<string, SkyEvent>()
  for (const event of events) byId.set(event.id, event)
  for (const target of plan.targets) {
    if (!byId.has(target.eventId)) byId.set(target.eventId, skyEventForTonightTarget(target))
  }
  return [...byId.values()]
}
