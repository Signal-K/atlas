// Step-by-step "how to see it" guide for events where timing and eyesight
// safety matter (solar and lunar eclipses, meteor shower peaks, comets) --
// computed from the actual event, the viewer's real location, and local time,
// not boilerplate.
import type { SkyEvent } from './db'
import { localSolarEclipseCircumstances } from './eclipseCircumstances.ts'
import { moonIlluminationPctAt } from './moonPhase.ts'
import { rankDarkSkySites } from './darkSky.ts'
import { formatZonedTime, meteorBestViewingInstant } from './eventTiming.mjs'

export interface GuideStep {
  label: string
  detail: string
}

interface GuideLocation {
  lat: number
  lon: number
  name: string
  timeZone?: string
}

// Target ids from eventSources/meteor-showers.mjs, plus the hyphenated ids used
// by the published shower catalogues.
const METEOR_RADIANT_NAMES: Record<string, string> = {
  quadrantids: 'Boötes',
  lyrids: 'Lyra',
  eta_aquariids: 'Aquarius',
  'eta-aquariids': 'Aquarius',
  perseids: 'Perseus',
  orionids: 'Orion',
  southern_taurids: 'Taurus',
  'southern-taurids': 'Taurus',
  northern_taurids: 'Taurus',
  'northern-taurids': 'Taurus',
  leonids: 'Leo',
  geminids: 'Gemini',
  ursids: 'Ursa Minor',
}

function radiantNameFor(target: string): string | undefined {
  const key = target.replace(/-\d{4}$/, '')
  return METEOR_RADIANT_NAMES[target] ?? METEOR_RADIANT_NAMES[key] ?? METEOR_RADIANT_NAMES[key.replace(/-/g, '_')]
}

function formatLocalTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  })
}

function formatLocalDate(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  })
}

function localHour(iso: string, timeZone?: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
    return Number(parts.find(part => part.type === 'hour')?.value ?? new Date(iso).getHours())
  } catch {
    return new Date(iso).getHours()
  }
}

function buildSolarEclipseGuide(event: SkyEvent, location: GuideLocation): GuideStep[] | null {
  if (event.target !== 'sun') return null
  const circumstances = localSolarEclipseCircumstances(event.startsAt, location.lat, location.lon)
  if (!circumstances) {
    return [
      {
        label: `Not visible from ${location.name}`,
        detail: 'This solar eclipse does not pass over this location, so it cannot be seen here. The eclipse is only visible from other regions of the world.',
      },
    ]
  }

  if (!circumstances.visible) {
    return [
      {
        label: `Not visible from ${location.name}`,
        detail: 'The Sun will be below the horizon here at the eclipse’s peak, so this eclipse won’t be observable from this location.',
      },
    ]
  }

  const steps: GuideStep[] = [
    {
      label: `What you'll see from ${location.name}`,
      detail:
        circumstances.kind === 'total'
          ? 'A total eclipse — the Moon fully covers the Sun here. Safe to view with the naked eye only during totality; use eclipse glasses for every other phase.'
          : `A ${circumstances.kind} eclipse — about ${circumstances.obscurationPct}% of the Sun's disc will be covered at maximum. Eclipse glasses (or a solar filter) are required for the entire event.`,
    },
  ]

  if (circumstances.partialBeginsAt) {
    steps.push({ label: 'Partial phase begins', detail: formatLocalTime(circumstances.partialBeginsAt, location.timeZone) })
  }
  if (circumstances.totalBeginsAt) {
    steps.push({ label: `${circumstances.kind === 'total' ? 'Totality' : 'Annularity'} begins`, detail: formatLocalTime(circumstances.totalBeginsAt, location.timeZone) })
  }
  steps.push({ label: 'Maximum eclipse', detail: formatLocalTime(circumstances.peakAt, location.timeZone) })
  if (circumstances.totalEndsAt) {
    steps.push({ label: `${circumstances.kind === 'total' ? 'Totality' : 'Annularity'} ends`, detail: formatLocalTime(circumstances.totalEndsAt, location.timeZone) })
  }
  if (circumstances.partialEndsAt) {
    steps.push({ label: 'Partial phase ends', detail: formatLocalTime(circumstances.partialEndsAt, location.timeZone) })
  }

  steps.push({
    label: 'Get set up',
    detail: 'Find a spot with a clear view toward the Sun’s path, arrive 15-20 minutes before the partial phase starts, and have eclipse glasses ready before it begins — don’t look through a phone camera or unfiltered lens.',
  })

  return steps
}

function buildLunarEclipseGuide(event: SkyEvent, location: GuideLocation): GuideStep[] {
  const startsAt = Date.parse(event.startsAt)
  const endsAt = Date.parse(event.endsAt)
  const hasWindow = Number.isFinite(startsAt) && Number.isFinite(endsAt) && endsAt > startsAt
  const steps: GuideStep[] = [
    {
      label: 'What you’ll see',
      detail: 'A lunar eclipse: Earth’s shadow darkens the Moon. Unlike a solar eclipse, it is safe to watch with the naked eye, binoculars or a telescope.',
    },
  ]
  if (hasWindow) {
    steps.push({
      label: 'Timing from ' + location.name,
      detail: `${formatLocalDate(event.startsAt, location.timeZone)}, ${formatLocalTime(event.startsAt, location.timeZone)} to ${formatLocalTime(event.endsAt, location.timeZone)}. Times are local to ${location.name}; clouds can hide the Moon.`,
    })
  }
  steps.push({
    label: 'Where to look',
    detail: 'Find the Moon in your sky. The eclipse is visible from anywhere the Moon is above your horizon while it happens, so look for it before the window starts.',
  })
  steps.push({
    label: 'Get set up',
    detail: 'Choose a spot with a clear view of the Moon and give your eyes a few minutes to adjust. Binoculars make the shadow and colour change easier to follow.',
  })
  return steps
}

function buildMeteorShowerGuide(event: SkyEvent, location: GuideLocation): GuideStep[] {
  const best = meteorBestViewingInstant(event.startsAt, location.timeZone, { lat: location.lat, lon: location.lon }, event.target)
  const peakLocalDate = best.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: location.timeZone })
  const peakLocalTime = formatZonedTime(best.toISOString(), location.timeZone, true)
  const moonPct = Math.round(moonIlluminationPctAt(best))
  const nearestSite = rankDarkSkySites(location.lat, location.lon, 1)[0]
  const hour = localHour(best.toISOString(), location.timeZone)
  const radiant = radiantNameFor(event.target)
  const timeHint = hour >= 0 && hour < 5
    ? 'This is after midnight, when the radiant is high and rates usually build toward dawn.'
    : hour >= 17
      ? 'This is in the evening. The radiant is up; rates often climb later if you can stay out.'
      : 'The radiant is up and the sky is dark at this hour.'

  const steps: GuideStep[] = [
    {
      label: `Best viewing time from ${location.name}`,
      detail: `${peakLocalDate} at ${peakLocalTime}. ${timeHint} The position changes through the night, so use this time as your best window.`,
    },
    {
      label: 'Moon interference',
      detail: moonPct > 50
        ? `The Moon is about ${moonPct}% lit on this night, so its glow will wash out fainter meteors. Face away from the Moon and look high in the sky.`
        : `The Moon is about ${moonPct}% lit — moonlight should leave most meteors visible.`,
    },
  ]

  if (radiant) {
    steps.push({
      label: 'Where to look',
      detail: `The radiant is in ${radiant}. Face that part of the sky, then lie back or recline so you can see as much sky as possible — meteors can appear all over the sky, not only at the radiant.`,
    })
  }

  steps.push({
    label: 'Get set up',
    detail: 'No equipment needed — this is a naked-eye event. Find a dark spot away from lights, let your eyes adapt for 20–30 minutes, and avoid looking at a bright phone screen.',
  })

  if (nearestSite) {
    steps.push({
      label: 'Best nearby dark sky',
      detail: `${nearestSite.name} (about ${Math.round(nearestSite.distanceKm)} km away, Bortle ${nearestSite.bortleClass}) if you can travel for a darker sky.`,
    })
  }

  return steps
}

function buildCometGuide(event: SkyEvent, location: GuideLocation): GuideStep[] {
  const baseTime = formatLocalTime(event.startsAt, location.timeZone)
  const baseDate = formatLocalDate(event.startsAt, location.timeZone)
  const steps: GuideStep[] = [
    {
      label: 'When to look',
      detail: `Start around ${baseDate} at ${baseTime} local time. A comet can change brightness and position from night to night, so check an up-to-date finder chart or the Sky Dictionary before you go out.`,
    },
    {
      label: 'What you need',
      detail: 'Start with binoculars: they show comets as a soft, fuzzy patch rather than a sharp star. A small telescope at low power shows more detail once you find it.',
    },
    {
      label: 'Get set up',
      detail: 'Pick a spot with a clear view toward the horizon and away from lights. Let your eyes adapt for 20 minutes and use averted vision (looking slightly to the side) to spot a faint glow.',
    },
  ]
  return steps
}

export function buildEventGuide(event: SkyEvent, location: GuideLocation): GuideStep[] | null {
  if (event.kind === 'eclipse') {
    return event.target === 'moon' ? buildLunarEclipseGuide(event, location) : buildSolarEclipseGuide(event, location)
  }
  if (event.kind === 'meteor_shower') return buildMeteorShowerGuide(event, location)
  if (event.kind === 'comet') return buildCometGuide(event, location)
  return null
}
