import assert from 'node:assert/strict'
import test from 'node:test'
import { METEOR_SHOWERS_2026, METEOR_SHOWER_CATALOGUE_VERSION, bestMeteorWindow, localActivityDates, localTimeZonePeak } from '../src/lib/meteorShowers.mjs'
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
test('IANA rules distinguish repeated fall-back clock time', () => {
  const f = date => new Intl.DateTimeFormat('en', { timeZone:'America/New_York', hour:'numeric', minute:'2-digit', timeZoneName:'short' }).format(date)
  assert.match(f(new Date('2026-11-01T05:30:00Z')), /1:30.*EDT/)
  assert.match(f(new Date('2026-11-01T06:30:00Z')), /1:30.*EST/)
})
