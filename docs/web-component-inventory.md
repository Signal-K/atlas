# Web component inventory

Open `/app/inspect` in a development build to preview these components without switching the main workspace between views. The workbench shows them in separate bordered fixtures and lets you hide all but the one being inspected.

| Component | Source | Fixture / checks | Notes |
| --- | --- | --- | --- |
| One thing to see | `src/components/DailyFocus.tsx` | `/app/inspect`, `e2e/component-workbench.spec.ts` | Sky position calculation uses the selected location and equipment. |
| Tonight briefing | `src/components/FeedBriefing.tsx` | `/app/inspect`, `e2e/component-workbench.spec.ts` | Fetches the same weather and event data as the feed; network failure is rendered as an explicit empty state. |
| Deep-sky Tonight | `src/components/DeepSkyTonightCard.tsx` + `src/lib/deepSkyTonight.ts` | `/app/inspect`, `test/deep-sky-tonight.test.mjs` | Pass a fixed `now` prop in scripted fixtures to pin the target list. |
| Sky navigation guide | `src/components/SkyNavigationGuide.tsx` | `/app/inspect`, `e2e/component-workbench.spec.ts` | Accessible SVG labels explain horizon, zenith, altitude and azimuth. |
| Dark-sky trip planner | `src/components/TripSuggestions.tsx` + `src/lib/tripTransport.ts` | sky-Pass feed `/app/hub` (free gate), `test/trip-transport.test.mjs`, `test/trip-suggestions.test.mjs` | Cycling, public transport and car, each with its own reach. Shows light pollution at home and at the nearest darker place, then saves the trip to the account's plan (`atlas_trip_plans`). Distances and times are straight-line estimates. Seed a local instance with `make seed-trips`. |

The workbench route and its rail link exist only in Vite development mode. It is not exposed in production builds. The automated suite does not replace visual review at desktop and phone widths; the weather-backed fixture depends on the Open-Meteo service and shows its unavailable state when that service cannot be reached.
