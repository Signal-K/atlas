import type { ObservationLogEntry, StreakState } from './db'

export const WEEKLY_OBSERVING_GOAL = 2

export interface HabitDay {
  dateKey: string
  label: string
  fullLabel: string
  dayNumber: number
  isToday: boolean
  isFuture: boolean
  done: boolean
  count: number
}

export interface ObservingHabitSummary {
  days: HabitDay[]
  nightsThisWeek: number
  goal: number
  goalMet: boolean
  loggedToday: boolean
  totalNights: number
  activeStreakWeeks: number
  streakThisWeek: boolean
  weekStartKey: string
  headline: string
  progressCopy: string
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function noon(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
}

function addDays(date: Date, days: number): Date {
  const next = noon(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Monday of the local calendar week that contains `date`. */
export function habitWeekStart(date: Date): Date {
  const d = noon(date)
  const offset = (d.getDay() + 6) % 7
  return addDays(d, -offset)
}

/**
 * Map of local civil date -> number of qualifying observing entries on that
 * night. Two sightings after midnight belong to the same night out, so the
 * habit strip counts nights rather than rows. Community sky-night hosts are
 * attendance, not a personal night outside, so they stay out of the count.
 */
function observingNights(entries: readonly ObservationLogEntry[]): Map<string, number> {
  const nights = new Map<string, number>()
  for (const entry of entries) {
    if (entry.communityNightHost) continue
    const at = new Date(entry.observedAt)
    if (Number.isNaN(at.getTime())) continue
    const key = localDateKey(at)
    nights.set(key, (nights.get(key) ?? 0) + 1)
  }
  return nights
}

export function summarizeObservingHabit(
  entries: readonly ObservationLogEntry[],
  streak: StreakState | undefined,
  now = new Date(),
  goal = WEEKLY_OBSERVING_GOAL,
): ObservingHabitSummary {
  const nights = observingNights(entries)
  const start = habitWeekStart(now)
  const weekStartKey = localDateKey(start)
  const previousWeekKey = localDateKey(addDays(start, -7))
  const todayKey = localDateKey(now)
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  const fullLabels = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

  const days: HabitDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index)
    const dateKey = localDateKey(date)
    const isToday = dateKey === todayKey
    const isFuture = dateKey > todayKey
    const count = nights.get(dateKey) ?? 0
    return {
      dateKey,
      label: labels[index],
      fullLabel: fullLabels[index],
      dayNumber: date.getDate(),
      isToday,
      isFuture,
      done: count > 0,
      count,
    }
  })

  const uniqueThisWeek = days.filter((day) => day.done).length
  const loggedToday = (nights.get(todayKey) ?? 0) > 0
  const goalMet = uniqueThisWeek >= goal
  const streakIsCurrent = Boolean(
    streak &&
      (streak.lastLoggedWeekStart === weekStartKey || streak.lastLoggedWeekStart === previousWeekKey),
  )
  const activeStreakWeeks = streakIsCurrent ? streak!.currentWeeks : 0
  const streakThisWeek = streak?.lastLoggedWeekStart === weekStartKey

  let headline: string
  if (goalMet) headline = 'Weekly goal complete'
  else if (loggedToday) headline = 'You showed up tonight'
  else if (activeStreakWeeks > 0) headline = `${activeStreakWeeks}-week observing rhythm`
  else if (uniqueThisWeek > 0) headline = 'One night down this week'
  else headline = 'Start your sky habit'

  let progressCopy: string
  if (goalMet) {
    progressCopy = 'Weekly goal complete. Every extra night builds the habit.'
  } else if (uniqueThisWeek === 0 && activeStreakWeeks > 0) {
    progressCopy = `Go out once this week to keep your ${activeStreakWeeks}-week rhythm going.`
  } else if (uniqueThisWeek === 0) {
    progressCopy = 'Two nights a week builds a steady sky habit. Start with tonight.'
  } else {
    progressCopy = `${uniqueThisWeek} of ${goal} nights outside this week. One more makes it a full week.`
  }

  return {
    days,
    nightsThisWeek: uniqueThisWeek,
    goal,
    goalMet,
    loggedToday,
    totalNights: nights.size,
    activeStreakWeeks,
    streakThisWeek,
    weekStartKey,
    headline,
    progressCopy,
  }
}
