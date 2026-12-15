import { buildEventGuide, type GuideStep } from '../lib/eventGuide'
import type { SkyEvent } from '../lib/db'

export interface EventGuideLocation {
  lat: number
  lon: number
  name: string
  timeZone?: string
}

/** Step-by-step viewing guide for an event at the viewer's location. */
export function EventGuide({ event, location }: { event: SkyEvent; location?: EventGuideLocation }) {
  if (!location) return null
  const steps: GuideStep[] | null = buildEventGuide(event, location)
  if (!steps || steps.length === 0) return null
  return <section className="event-guide" aria-label="How to see this event" data-component="event-guide">
    <h3>How to see it from {location.name}</h3>
    <ol className="event-guide-steps">
      {steps.map((step, index) => <li key={`${index}-${step.label}`}><strong>{step.label}</strong><p>{step.detail}</p></li>)}
    </ol>
  </section>
}
