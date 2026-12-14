import type { CurrentLocation } from './currentLocation.js'
export interface MeteorShower2026 { id:string; name:string; radiant:string; ra:number; dec:number; activityStart:string; activityEnd:string; peakUtcDate:string; nominalPeakUtc?:string; nominalPeakUtcRange?:string; zhr:number }
export const METEOR_SHOWER_CATALOGUE_VERSION:string
export const METEOR_SHOWER_SOURCE:string
export const METEOR_SHOWERS_2026:MeteorShower2026[]
export function bestMeteorWindow(shower:MeteorShower2026,place:CurrentLocation,now?:Date):{start:Date;end:Date;date:string;radiantAltitude:number;sunAltitude:number;moonPct:number;peak:Date|null;peakDayLocal:string}|null
export function formatLocalDateTime(date:Date,timeZone:string):string
export function localActivityDates(shower:MeteorShower2026,timeZone:string):{start:string;end:string;peak:string}
export function localTimeZonePeak(shower:MeteorShower2026,timeZone:string):string
export function showersForDate(now?:Date):MeteorShower2026[]
