# Public transport integration

Status: the app builds the request and displays the answer; the provider key is
not set on any deployment yet.

## What is live

- Cloudflare Pages Function `functions/trips/journey.ts` serves
  `GET /trips/journey?from=lat,lon&to=lat,lon`.
- It calls the Google Routes API (`computeRoutes`) with `travelMode: TRANSIT`
  and `routingPreference: FEWER_TRANSFERS`.
- The browser calls it from `src/lib/tripJourney.ts`. The planner shows the
  returned time and change count under the selected trip option.
- `GET /trips/journey?status=1` answers `{ configured: boolean }` without
  calling the provider. The planner asks this once per load and shows the
  public-transport button only when a key is set, so an unconfigured deploy
  does not offer a check that cannot work.
- No key, no route, an upstream error, or a deployment without Pages Functions
  all return a small `{ ok: false, reason }` value. The planner keeps its
  straight-line estimate and says the real time is unavailable.

The function deploys with the existing Pages pipeline: Wrangler bundles the
root `functions/` folder on every deploy, preview included.

## Setup

1. Create a Google Cloud project and enable the **Routes API**.
2. Create an API key, and restrict it to the Routes API.
3. In Cloudflare Pages -> the `atlas` project -> Settings -> Environment
   variables, add `GOOGLE_ROUTES_KEY` for Production and Preview. It is a
   secret: do not add a `VITE_` prefix.
4. Redeploy. The "Check public transport time" button appears on a trip option
   once `/trips/journey?status=1` reports the key; tap it to test.

`GOOGLE_ROUTES_KEY` is documented in `.env.example` and is never read by the
frontend bundle.

## Terms to keep in mind

- **EEA billing address:** Google's Routes policy forbids using route
  descriptions or steps "with any map" for EEA accounts. Atlas shows only a
  duration and a change count, and opens full steps in Google Maps itself. Do
  not add a map overlay of the returned route without legal review.
- **Beta:** transit and bicycle routing are beta; Google may change them.
- **Caching:** route content is not cached. The endpoint sends
  `cache-control: no-store`.
- **Cost:** 10,000 free Essentials events per month, then about $5 per 1,000.
  A journey check costs one event.

## Why this provider

- **Transitous** (community MOTIS) has the best open European coverage, but its
  usage policy forbids commercial use, and Atlas sells Sky Pass.
- **Mapbox** has no public transport profile.
- **TravelTime** and **Navitia** cover Europe well but need a contract or a
  per-network token before launch.
- **Self-hosted MOTIS** is the clean long-term option for Europe: MIT licence,
  OpenStreetMap + GTFS input, one small server per region. Cloudflare
  Containers can run the MOTIS image and a Worker can proxy it, so this stays
  on the same platform. It needs a GTFS feed plan and a paid Containers
  allocation, so it is a separate slice.

## Next slice

1. Set the key and check a few real journeys (Tallinn, Berlin, London).
2. Compare the real duration with the straight-line estimate and tune the
   assumed speeds in `src/lib/tripTransport.ts`.
3. Add OpenRouteService for real cycling times and reach rings
   (`docs/light-pollution-api-research.md` covers the light-pollution side).
4. If Google's cost or EEA policy becomes a problem, replace the upstream in
   `functions/trips/journey.ts` with a MOTIS Container. The client shape stays
   the same.
