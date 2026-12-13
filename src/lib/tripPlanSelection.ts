import type { TripPlan } from './tripPlans'

// Which saved trip is in force on a date? A plan can hold several dated
// trips, so the answer must come from the trips, not from "the first row".
//
// The covering trip wins. When none covers the date, the next trip to start is
// the useful answer (the feed should show where the person is going). When
// every trip is in the past, the most recent one is the best available answer;
// callers that need "am I away right now" still check the legs.
export function selectActiveTrip(trips: readonly TripPlan[], todayKey: string): TripPlan | null {
  const sorted = [...trips].sort((a, b) => a.startDate.localeCompare(b.startDate))
  return (
    sorted.find((trip) => trip.startDate <= todayKey && todayKey <= trip.endDate)
    ?? sorted.find((trip) => trip.startDate > todayKey)
    ?? sorted[sorted.length - 1]
    ?? null
  )
}
