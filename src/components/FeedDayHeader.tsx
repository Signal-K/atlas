import type { FeedDayInfo } from '../lib/feedNewsletter'

// Highlighted date divider between Feed days: a compact calendar tile with
// the weekday, day number and month, plus the relative label (Today /
// Tomorrow) and the full spoken date.
export function FeedDayHeader({ info, timeZone, small = false, headingLevel = 2 }: {
  info: FeedDayInfo
  timeZone?: string
  small?: boolean
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  return <header className={`feed-day-head${small ? ' feed-day-head-small' : ''}`}>
    <span className="feed-day-date" aria-hidden="true">
      <span className="feed-day-weekday">{info.weekday}</span>
      <span className="feed-day-number">{info.dayNumber}</span>
      <span className="feed-day-month">{info.monthShort}</span>
    </span>
    <span className="feed-day-title">
      {info.relative && <span className="feed-day-relative">{info.relative}</span>}
      <Heading className="feed-day-label">{info.label}</Heading>
      {timeZone === 'UTC' && <span className="feed-day-zone">UTC</span>}
    </span>
    <span className="feed-day-rule" aria-hidden="true" />
  </header>
}
