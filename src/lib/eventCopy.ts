// Event rows come from several sources. Some older rows still carry a raw
// ISO peak timestamp and a provenance URL. Keep the data intact, but show
// readable copy in the interface.
const PEAK_PATTERN = /Peak near (\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}) UTC\./g
const SOURCE_PATTERN = /\n\nData source: ([^(]+?)\s*\([^)]+\)\./g

export function formatEventCopy(text: string, timeZone: string): string {
  if (!text) return text
  return text
    .replace(PEAK_PATTERN, (_, year: string, month: string, day: string, hour: string, minute: string) => {
      const peak = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)))
      if (Number.isNaN(peak.getTime())) return _
      const label = peak.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
        timeZoneName: 'short',
      })
      return `Peak near ${label}.`
    })
    .replace(SOURCE_PATTERN, '\n\nSource: $1.')
}
