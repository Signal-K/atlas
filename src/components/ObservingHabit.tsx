import { useMemo } from 'react'
import type { ObservationLogEntry, StreakState } from '../lib/db'
import { summarizeObservingHabit } from '../lib/observingHabit'
import { MobileIcon } from './mobile/MobileIcon'

export function ObservingHabit({
  entries,
  streak,
  onLog,
  justLogged = false,
}: {
  entries: readonly ObservationLogEntry[]
  streak: StreakState | undefined
  onLog: () => void
  justLogged?: boolean
}) {
  const habit = useMemo(() => summarizeObservingHabit(entries, streak), [entries, streak])
  const rhythmLabel = habit.activeStreakWeeks > 0
    ? `${habit.activeStreakWeeks} week${habit.activeStreakWeeks === 1 ? '' : 's'} in a row`
    : 'New rhythm'

  return (
    <section className={`habit-card${habit.goalMet ? ' is-complete' : ''}`} aria-label="Observing habit">
      <header className="habit-head">
        <div>
          <p className="eyebrow">Your observing habit</p>
          <h2>{habit.headline}</h2>
        </div>
        <div className="habit-streak" aria-label={rhythmLabel}>
          <strong>{habit.activeStreakWeeks}</strong>
          <span>week rhythm</span>
        </div>
      </header>

      <ol className="habit-week" aria-label="This week’s nights outside">
        {habit.days.map((day) => {
          const state = day.done ? 'observed' : day.isToday ? 'today, not logged yet' : day.isFuture ? 'upcoming' : 'no entry'
          return (
            <li
              key={day.dateKey}
              className={`habit-day${day.done ? ' is-done' : ''}${day.isToday ? ' is-today' : ''}${day.isFuture ? ' is-future' : ''}`}
              aria-label={`${day.fullLabel} ${day.dayNumber}: ${state}`}
            >
              <span className="habit-day-label" aria-hidden="true">{day.label}</span>
              <span className="habit-day-dot" aria-hidden="true">
                {day.done ? <MobileIcon name="check" size={15} /> : day.isFuture ? '' : day.dayNumber}
              </span>
            </li>
          )
        })}
      </ol>

      <div className="habit-foot">
        <p>
          {habit.progressCopy}
          {habit.totalNights > 0 && (
            <span className="habit-total"> · {habit.totalNights} {habit.totalNights === 1 ? 'night' : 'nights'} logged</span>
          )}
        </p>
        <button type="button" className="az-btn az-btn-primary habit-log-btn" onClick={onLog}>
          <MobileIcon name={habit.loggedToday ? 'plus' : 'eye'} size={17} />
          {habit.loggedToday ? 'Add another sighting' : habit.nightsThisWeek > 0 ? 'Log tonight outside' : 'Log a night outside'}
        </button>
      </div>

      {justLogged && (
        <p className="habit-celebration" role="status">
          <span className="habit-celebration-mark" aria-hidden="true">✦</span>
          Night logged. Showing up is how the habit sticks.
        </p>
      )}
    </section>
  )
}
