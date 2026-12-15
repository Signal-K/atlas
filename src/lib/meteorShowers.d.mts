import type { CurrentLocation } from './currentLocation.js'
export interface MeteorShower2026 { id:string; name:string; radiant:string; ra:number; dec:number; activityStart:string; activityEnd:string; peakUtcDate:string; nominalPeakUtc?:string; nominalPeakUtcRange?:string; zhr:number }
export const METEOR_SHOWER_CATALOGUE_VERSION:string
export const METEOR_SHOWER_SOURCE:string
export const METEOR_SHOWER_GUIDE_VERSION:string
export const METEOR_SHOWERS_2026:MeteorShower2026[]
export const METEOR_SHOWERS_2027:MeteorShower2026[]
export const METEOR_SHOWERS:MeteorShower2026[]
export const METEOR_SHOWER_CATALOGUES:{year:number;version:string;source:string;showers:MeteorShower2026[]}[]
export function meteorShowerYear(shower:MeteorShower2026):number
export function meteorCatalogueFor(shower:MeteorShower2026):{year:number;version:string;source:string;showers:MeteorShower2026[]}
export function findMeteorShower(id:string):MeteorShower2026|null
export function showerState(shower:MeteorShower2026,now?:Date):{state:'active'|'upcoming'|'ended';startsAt:Date;endsAt:Date}
export function bestMeteorWindow(shower:MeteorShower2026,place:CurrentLocation,now?:Date):{start:Date;end:Date;date:string;radiantAltitude:number;sunAltitude:number;moonPct:number;peak:Date|null;peakDayLocal:string}|null
export function formatLocalDate(dateKey:string):string
export function formatLocalDateTime(date:Date,timeZone:string):string
export function localActivityDates(shower:MeteorShower2026,timeZone:string):{start:string;end:string;peak:string}
export function localTimeZonePeak(shower:MeteorShower2026,timeZone:string):string
export function showersForDate(now?:Date):MeteorShower2026[]
export function featuredMeteorShower(now?:Date):MeteorShower2026|null
export function showersByYear(now?:Date):[number,MeteorShower2026[]][]
