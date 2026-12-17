import { useCallback, useEffect, useState } from 'react'
import { getTonightPlan, type TonightPlan } from './tonightTargets'
import { fetchViewingForecast, type ViewingForecast } from './weather'
import type { CurrentLocation } from './currentLocation'

export interface TonightSnapshot {
  plan: TonightPlan | null
  forecast: ViewingForecast | null
  loading: boolean
  refresh: () => void
}

/**
 * One shared weather + sky-plan request per location/night. The hero briefing,
 * the plan sheet and the target shortlist all read this snapshot so opening
 * the app does not fire three copies of the same Open-Meteo request.
 */
export function useTonightPlan(
  city: Pick<CurrentLocation, 'lat' | 'lon' | 'timeZone'>,
  catalogueKey = '',
): TonightSnapshot {
  const [plan, setPlan] = useState<TonightPlan | null>(null)
  const [forecast, setForecast] = useState<ViewingForecast | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setPlan(null)
    setForecast(null)
    void (async () => {
      const weather = await fetchViewingForecast(city.lat, city.lon, 7).catch(() => ({
        days: [],
        timeZone: city.timeZone,
      }))
      if (!active) return
      setForecast(weather)
      try {
        const tonight = await getTonightPlan(city.lat, city.lon, new Date(), city.timeZone, weather)
        if (active) setPlan(tonight)
      } catch {
        if (active) setPlan(null)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [city.lat, city.lon, city.timeZone, catalogueKey, attempt])

  const refresh = useCallback(() => setAttempt((value) => value + 1), [])

  return { plan, forecast, loading, refresh }
}
