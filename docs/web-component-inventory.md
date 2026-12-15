# Web component inventory

Open `/app/inspect` in a development build to preview these components without switching the main workspace between views. The workbench shows them in separate bordered fixtures and lets you hide all but the one being inspected.

| Component | Source | Fixture / checks | Notes |
| --- | --- | --- | --- |
| One thing to see | `src/components/DailyFocus.tsx` | `/app/inspect`, `e2e/component-workbench.spec.ts` | Sky position calculation uses the selected location and equipment. |
| Tonight briefing | `src/components/FeedBriefing.tsx` | `/app/inspect`, `e2e/component-workbench.spec.ts` | Fetches the same weather and event data as the feed; network failure is rendered as an explicit empty state. |
| Deep-sky Tonight | `src/components/DeepSkyTonightCard.tsx` + `src/lib/deepSkyTonight.ts` | `/app/inspect`, `test/deep-sky-tonight.test.mjs` | Pass a fixed `now` prop in scripted fixtures to pin the target list. |
| Sky navigation guide | `src/components/SkyNavigationGuide.tsx` | `/app/inspect`, Skills tree, Feed; `e2e/component-workbench.spec.ts` | Accessible SVG diagram explains horizon, zenith, altitude and azimuth. Labels sit clear of the dome and altitude arc. |
| Event viewing guide | `src/components/EventGuide.tsx` + `src/lib/eventGuide.ts` | `/app/inspect`, event detail sheet; `test/event-guide.test.mjs` | Computes local steps for visible solar and lunar eclipses, meteor showers and comets. Returns nothing without a chosen location. |
| Dark-sky trip suggestions | `src/components/TripSuggestions.tsx` + `src/lib/tripSuggestions.ts` | `/app/inspect` (free gate), `test/trip-suggestions.test.mjs` | Ranked by estimated sky improvement, then straight-line proximity. Save path requires an entitled PocketBase session; model save boundary is injectable for failure tests. |

The workbench route and its rail link exist only in Vite development mode. It is not exposed in production builds. The automated suite does not replace visual review at desktop and phone widths; the weather-backed fixture depends on the Open-Meteo service and shows its unavailable state when that service cannot be reached.
