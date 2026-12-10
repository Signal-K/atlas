import { useState } from 'react'
import { DailyFocus } from './DailyFocus'
import { FeedBriefing } from './FeedBriefing'
import { DeepSkyTonightCard } from './DeepSkyTonightCard'
import { SkyNavigationGuide } from './SkyNavigationGuide'
import { TripSuggestions } from './TripSuggestions'
import type { CurrentLocation } from '../lib/currentLocation'
import { trackEvent } from '../lib/analytics'

const ITEMS = [
  ['daily-focus', 'One thing to see'],
  ['feed-briefing', 'Tonight conditions and time window'],
  ['deep-sky-tonight', 'Deep-sky target planner'],
  ['sky-navigation-guide', 'Sky navigation explainer'],
  ['trip-suggestions', 'Sky Pass trip suggestion gate'],
] as const

export function ComponentWorkbench({ city }: { city: CurrentLocation }) {
  const [visible, setVisible] = useState<string[]>(ITEMS.map(([id]) => id))
  function toggle(id: string) {
    setVisible(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }
  return <section className="component-workbench" aria-label="Component workbench">
    <p>Development-only fixtures let you inspect each web component on its own. Weather-backed previews still use the same forecast service as Tonight.</p>
    <fieldset className="component-workbench-controls"><legend>Components to preview</legend>{ITEMS.map(([id, label]) => <label key={id}><input type="checkbox" checked={visible.includes(id)} onChange={() => toggle(id)} />{label}</label>)}</fieldset>
    {visible.includes('daily-focus') && <section className="component-preview" data-component="daily-focus"><h2>One thing to see</h2><DailyFocus city={city} equipment="small" onOpenTarget={() => undefined} onShowMore={() => undefined} /></section>}
    {visible.includes('feed-briefing') && <section className="component-preview" data-component="feed-briefing"><h2>Tonight briefing</h2><FeedBriefing city={city} catalogueKey="workbench-fixture" /></section>}
    {visible.includes('deep-sky-tonight') && <section className="component-preview" data-component="deep-sky-tonight"><DeepSkyTonightCard lat={city.lat} lon={city.lon} timeZone={city.timeZone} /></section>}
    {visible.includes('sky-navigation-guide') && <section className="component-preview" data-component="sky-navigation-guide"><h2>Sky navigation</h2><SkyNavigationGuide /></section>}
    {visible.includes('trip-suggestions') && <section className="component-preview" data-component="trip-suggestions"><TripSuggestions city={city} entitled={false} onUpgrade={() => trackEvent('Component workbench action', { component: 'trip-suggestions', action: 'upgrade_preview' })} /></section>}
  </section>
}
