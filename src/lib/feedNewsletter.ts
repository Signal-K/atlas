import type { SkyEvent } from './db'

// Day-based grouping for the newsletter Feed. Everything is computed from
// real event times in the viewer's zone: an ongoing multi-day event belongs
// to today, ended events leave the Feed, and every other event sits under its
// local calendar day.
export interface FeedDayInfo {
  key: string
  weekday: string
  weekdayLong: string
  dayNumber: string
  monthShort: string
  monthLong: string
  year: string
  relative: 'Today' | 'Tomorrow' | null
  label: string
  monthYear: string
}

export interface FeedDayGroup extends FeedDayInfo {
  events: SkyEvent[]
}

const dateKeyFormatters = new Map<string, Intl.DateTimeFormat>()

export function dateKeyInZone(date: Date, timeZone: string): string {
  let formatter = dateKeyFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    dateKeyFormatters.set(timeZone, formatter)
  }
  return formatter.format(date)
}

function addDaysToKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days, 12)).toISOString().slice(0, 10)
}

export function feedDayInfo(key: string, timeZone: string, now: Date = new Date()): FeedDayInfo {
  const date = new Date(`${key}T12:00:00Z`)
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date)
  const todayKey = dateKeyInZone(now, timeZone)
  const tomorrowKey = addDaysToKey(todayKey, 1)
  const weekdayLong = format({ weekday: 'long' })
  const dayNumber = format({ day: '2-digit' })
  const monthLong = format({ month: 'long' })
  const monthShort = format({ month: 'short' })
  const year = format({ year: 'numeric' })
  return {
    key,
    weekday: format({ weekday: 'short' }),
    weekdayLong,
    dayNumber,
    monthShort,
    monthLong,
    year,
    relative: key === todayKey ? 'Today' : key === tomorrowKey ? 'Tomorrow' : null,
    label: `${weekdayLong}, ${Number(dayNumber)} ${monthLong}`,
    monthYear: `${monthShort} ${year}`,
  }
}

/** The date an event belongs to in the Feed, or null when it has already ended. */
export function effectiveFeedDate(event: Pick<SkyEvent, 'startsAt' | 'endsAt'>, now: Date = new Date()): Date | null {
  const start = new Date(event.startsAt).getTime()
  if (!Number.isFinite(start)) return null
  const end = new Date(event.endsAt).getTime()
  const at = now.getTime()
  if (Number.isFinite(end) && end < at) return null
  if (start <= at && (!Number.isFinite(end) || end >= at)) return now
  return new Date(start)
}

export function groupFeedEvents(
  events: SkyEvent[],
  timeZone: string,
  now: Date = new Date(),
  options: { excludeIds?: Set<string>; excludeKinds?: Set<string> } = {},
): FeedDayGroup[] {
  const grouped = new Map<string, SkyEvent[]>()
  const nowMs = now.getTime()
  for (const event of events) {
    if (options.excludeIds?.has(event.id) || options.excludeKinds?.has(event.kind)) continue
    const at = effectiveFeedDate(event, now)
    if (!at) continue
    const key = dateKeyInZone(at, timeZone)
    const list = grouped.get(key)
    if (list) list.push(event)
    else grouped.set(key, [event])
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({
      ...feedDayInfo(key, timeZone, now),
      events: list.sort((a, b) => {
        const aOngoing = new Date(a.startsAt).getTime() <= nowMs && new Date(a.endsAt).getTime() >= nowMs ? 0 : 1
        const bOngoing = new Date(b.startsAt).getTime() <= nowMs && new Date(b.endsAt).getTime() >= nowMs ? 0 : 1
        return aOngoing - bOngoing || new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() || a.title.localeCompare(b.title)
      }),
    }))
}
