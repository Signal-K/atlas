// Event-source plugin: major annual meteor showers. Peak dates recur on
// an IMO solar longitude, not a fixed UTC date. The client shares the peak
// solver so stale catalogue rows also display the corrected date and time.

import { meteorPeakForYear } from './showerPeaks.mjs'

const SHOWERS = [
  {
    name: 'Quadrantids',
    target: 'quadrantids',
    description: 'A short, sharp peak known for bright fireballs, radiating from the constellation Boötes.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/32/QUADRANTID_meteor_on_January_3_2009.jpg',
  },
  {
    name: 'Lyrids',
    target: 'lyrids',
    description: 'One of the oldest recorded showers, radiating from Lyra, with fast, bright meteors.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/01/02-Lyrid_Meteor_Shower_2022-nX-3.jpg',
  },
  {
    name: 'Eta Aquariids',
    target: 'eta_aquariids',
    description: 'Debris from Halley’s Comet, best seen from the Southern Hemisphere before dawn.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/f/fd/Eta_Aquariids%2C_Elbe-Parey_%28Collage%29_01.jpg',
  },
  {
    name: 'Perseids',
    target: 'perseids',
    description: 'The most popular shower of the year: reliable rates, warm summer nights, and frequent fireballs, radiating from Perseus.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/31/Aurora_and_perseids.jpg',
  },
  {
    name: 'Orionids',
    target: 'orionids',
    // The 2026 gold window is 19 October through 8 November, inclusive.
    // The sharp peak is the night of 21–22 October; the stored window is the
    // whole activity, not only the peak night.
    activeStart: { month: 10, day: 19 },
    activeEnd: { month: 11, day: 8 },
    description: 'A second shower from Halley’s Comet debris, radiating from Orion with fast, occasionally bright meteors. Active from 19 October through 8 November; the peak night is 21–22 October.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/3/39/Orionids_Meteor_shower.jpg',
  },
  {
    name: 'Leonids',
    target: 'leonids',
    description: 'Known for producing meteor storms roughly every 33 years; typical years show modest but fast, bright meteors.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/e/e2/Leonid_Meteor_Storm_1833.jpg',
  },
  {
    name: 'Southern Taurids',
    target: 'southern_taurids',
    description: 'A long-running shower with slow meteors and a reputation for bright fireballs, radiating from Taurus.',
  },
  {
    name: 'Northern Taurids',
    target: 'northern_taurids',
    description: 'A long-running shower that can produce bright fireballs, radiating from Taurus.',
  },
  {
    name: 'Geminids',
    target: 'geminids',
    description: 'Widely considered the best shower of the year: high rates of bright, slow meteors, radiating from Gemini.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/5/5b/Geminid_meteor_shower.jpg',
  },
  {
    name: 'Ursids',
    target: 'ursids',
    description: 'A minor, often-overlooked shower near the winter solstice, radiating from Ursa Minor.',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/c/ce/Ursids_meteor_shower_over_a_saguaro_in_Arizona%2C_US.jpg',
  },
]

function activityBounds(shower, year) {
  const peak = meteorPeakForYear(shower.target, year)
  if (shower.activeStart && shower.activeEnd) {
    const peakMonth = peak.getUTCMonth() + 1
    const startYear = shower.activeStart.month > peakMonth ? year - 1 : year
    const endYear = shower.activeEnd.month < peakMonth ? year + 1 : year
    return {
      peak,
      startsAt: new Date(Date.UTC(startYear, shower.activeStart.month - 1, shower.activeStart.day, 0, 0, 0)).toISOString(),
      endsAt: new Date(Date.UTC(endYear, shower.activeEnd.month - 1, shower.activeEnd.day, 23, 59, 59)).toISOString(),
    }
  }
  // Show a broad three-night viewing window around each computed peak.
  return {
    peak,
    startsAt: new Date(peak.getTime() - 42 * 3_600_000).toISOString(),
    endsAt: new Date(peak.getTime() + 42 * 3_600_000).toISOString(),
  }
}

export function orionidsActivity(year) {
  const shower = SHOWERS.find((item) => item.name === 'Orionids')
  const bounds = activityBounds(shower, year)
  return {
    target: shower.target,
    year,
    startsAt: bounds.startsAt,
    endsAt: bounds.endsAt,
    peakAt: bounds.peak.toISOString(),
  }
}

function eventForYear(shower, year) {
  const { peak, startsAt, endsAt } = activityBounds(shower, year)
  const peakDescription = `Peak near ${peak.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC.`
  return {
    kind: 'meteor_shower',
    target: shower.target,
    title: `${shower.name} Meteor Shower`,
    description: `${shower.description} ${peakDescription}`,
    content: `${shower.description} ${peakDescription} Best viewed once the sky is dark and, on a moonlit peak, after moonset, away from light pollution, once your eyes have adapted to the dark for 20-30 minutes.`,
    starts_at: startsAt,
    ends_at: endsAt,
    ...(shower.imageUrl ? { image_url: shower.imageUrl, image_credit: shower.imageCredit ?? 'Wikimedia Commons' } : {}),
  }
}

export async function fetchEvents({ now = new Date(), windowDays = 90 } = {}) {
  const start = now.getTime()
  const end = start + windowDays * 86_400_000
  const events = []

  for (const shower of SHOWERS) {
    for (let year = now.getUTCFullYear(); year <= new Date(end).getUTCFullYear(); year += 1) {
      const event = eventForYear(shower, year)
      const startsAt = new Date(event.starts_at).getTime()
      const endsAt = new Date(event.ends_at).getTime()
      if (startsAt <= end && endsAt >= start) events.push(event)
    }
  }

  return events
}
