import assert from 'node:assert/strict'
import test from 'node:test'
import { METEOR_SHOWERS_2026, METEOR_SHOWERS_2027, METEOR_SHOWER_CATALOGUES, METEOR_SHOWER_CATALOGUE_VERSION, METEOR_SHOWER_GUIDE_VERSION, bestMeteorWindow, findMeteorShower, formatLocalDate, localActivityDates, localTimeZonePeak, showerState, showersByYear, showersForDate } from '../src/lib/meteorShowers.mjs'
import { meteorPeakForYear } from '../src/lib/eventSources/showerPeaks.mjs'
const geminids = METEOR_SHOWERS_2026.find(shower => shower.id === 'geminids-2026')
const perth = { name:'Perth', lat:-31.9505, lon:115.8605, timeZone:'Australia/Perth' }
const melbourne = { name:'Melbourne', lat:-37.8136, lon:144.9631, timeZone:'Australia/Melbourne' }
const tallinn = { name:'Tallinn', lat:59.437, lon:24.7536, timeZone:'Europe/Tallinn' }
test('catalogue keeps the IMO 2026 Geminid peak and stable shower identities', () => {
  assert.equal(METEOR_SHOWER_CATALOGUE_VERSION, 'imo-2026-v1')
  assert.equal(geminids.nominalPeakUtc, '2026-12-14T14:00:00Z')
  assert.equal(geminids.activityStart, '2026-12-04')
  assert.equal(geminids.activityEnd, '2026-12-20')
  assert.equal(geminids.ra, 112); assert.equal(geminids.dec, 33)
})
test('Geminid peak converts into Perth, Melbourne daylight-saving time, and Tallinn', () => {
  assert.match(localTimeZonePeak(geminids, perth.timeZone), /Mon, Dec 14, 10:00 PM/)
  assert.match(localTimeZonePeak(geminids, melbourne.timeZone), /Tue, Dec 15, 1:00 AM/)
  assert.match(localTimeZonePeak(geminids, tallinn.timeZone), /Mon, Dec 14, 4:00 PM/)
  assert.equal(localActivityDates(geminids, perth.timeZone).peak, '2026-12-14')
})
test('dark window is location-specific and labels the following local date', () => {
  const now = new Date('2026-12-14T12:00:00Z')
  for (const place of [perth, melbourne, tallinn]) {
    const window = bestMeteorWindow(geminids, place, now)
    assert.ok(window)
    assert.equal(window.date, '2026-12-15')
    assert.ok(window.radiantAltitude >= 15 && window.sunAltitude <= -12)
  }
  const perthWindow = bestMeteorWindow(geminids, perth, now)
  assert.ok(perthWindow.start.getTime() > Date.parse(geminids.nominalPeakUtc) && perthWindow.date !== perthWindow.peakDayLocal, 'Perth’s best dark window begins after the nominal maximum and crosses into the next local date')
})
test('unknown zone and below-horizon radiant return no window', () => {
  assert.equal(bestMeteorWindow(geminids, { ...perth, timeZone:undefined }, new Date('2026-12-14T12:00:00Z')), null)
  const eta = METEOR_SHOWERS_2026.find(shower => shower.id === 'eta-aquariids-2026')
  assert.equal(bestMeteorWindow(eta, { name:'South Pole', lat:-89, lon:0, timeZone:'Antarctica/McMurdo' }, new Date('2026-05-01T00:00:00Z')), null)
})
test('the 2027 IMO calendar extends the guide through the whole year', () => {
  assert.equal(METEOR_SHOWER_GUIDE_VERSION, 'imo-2026-2027-v1')
  assert.equal(METEOR_SHOWERS_2027.length, 10)
  assert.deepEqual(METEOR_SHOWER_CATALOGUES.map(catalogue => catalogue.year), [2026, 2027])
  assert.equal(METEOR_SHOWER_CATALOGUES[1].version, 'imo-2027-v1')
  assert.equal(findMeteorShower('ursids-2027').activityStart, '2027-12-17')
  assert.equal(findMeteorShower('quadrantids-2027').activityStart, '2026-12-28')
  const jan1 = showersForDate(new Date('2027-01-01T12:00:00Z'))
  assert.ok(jan1.some(shower => shower.id === 'quadrantids-2027'), 'Quadrantids are active on 1 January 2027')
  assert.ok(jan1.some(shower => shower.id === 'geminids-2027'), 'the 2027 Geminids are upcoming on 1 January 2027')
  const groups = showersByYear(new Date('2026-12-15T12:00:00Z'))
  assert.deepEqual(groups.map(([year]) => year), [2026, 2027])
  assert.equal(groups[1][1].length, 10)
  assert.ok(formatLocalDate('2027-08-13').includes('2027'))
})

test('shower status follows activity dates, not the dark-window search', () => {
  const ursids = findMeteorShower('ursids-2026')
  assert.equal(showerState(ursids, new Date('2026-12-15T12:00:00Z')).state, 'upcoming')
  assert.equal(showerState(ursids, new Date('2026-12-20T12:00:00Z')).state, 'active')
  assert.equal(showerState(ursids, new Date('2026-12-27T12:00:00Z')).state, 'ended')
})

test('2027 Geminid peak converts to local time', () => {
  const geminids2027 = findMeteorShower('geminids-2027')
  assert.equal(geminids2027.nominalPeakUtc, '2027-12-14T20:00:00Z')
  assert.match(localTimeZonePeak(geminids2027, melbourne.timeZone), /Wed, Dec 15, 7:00 AM/)
  assert.match(localTimeZonePeak(geminids2027, perth.timeZone), /Wed, Dec 15, 4:00 AM/)
})

test('solar-longitude peak solver agrees with the 2027 IMO dates', () => {
  const expected = {
    quadrantids: '2027-01-04', lyrids: '2027-04-23', eta_aquariids: '2027-05-06', perseids: '2027-08-13', orionids: '2027-10-22',
    southern_taurids: '2027-11-06', northern_taurids: '2027-11-13', leonids: '2027-11-18', geminids: '2027-12-14', ursids: '2027-12-23',
  }
  for (const [target, date] of Object.entries(expected)) {
    const peak = meteorPeakForYear(target, 2027)
    const delta = Math.abs(peak.getTime() - Date.parse(`${date}T12:00:00Z`))
    assert.ok(delta < 36 * 3_600_000, `${target} 2027 peak ${peak.toISOString()} is near ${date}`)
  }
})

test('date-only 2027 activity and peak dates do not shift in UTC+14', () => {
  const orionids = findMeteorShower('orionids-2027')
  const kiritimati = 'Pacific/Kiritimati'
  assert.deepEqual(localActivityDates(orionids, kiritimati), { start: '2027-10-02', end: '2027-11-07', peak: '2027-10-22' })
  assert.match(localTimeZonePeak(orionids, kiritimati), /Fri, Oct 22, 2027 \(nominal peak date\)/)
})

test('Quadrantids 2027 dark window scans the whole activity period for Tallinn', () => {
  const quadrantids = findMeteorShower('quadrantids-2027')
  const window = bestMeteorWindow(quadrantids, tallinn, new Date('2026-12-15T12:00:00Z'))
  assert.ok(window)
  assert.ok(window.date >= '2027-01-01' && window.date <= '2027-01-06', `best night ${window.date} should sit near the 4 Jan peak`)
  assert.ok(window.radiantAltitude >= 25, 'the best window should use the higher January radiant, not the low 28 Dec start')
})

test('IANA rules distinguish repeated fall-back clock time', () => {
  const f = date => new Intl.DateTimeFormat('en', { timeZone:'America/New_York', hour:'numeric', minute:'2-digit', timeZoneName:'short' }).format(date)
  assert.match(f(new Date('2026-11-01T05:30:00Z')), /1:30.*EDT/)
  assert.match(f(new Date('2026-11-01T06:30:00Z')), /1:30.*EST/)
})
