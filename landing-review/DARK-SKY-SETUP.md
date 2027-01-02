# DarkSkySites model (landing review only)

Official reference: https://www.darkskysites.com/api-access and https://www.darkskysites.com/api-terms.

Keep the API key in the encrypted GitHub repository Actions secret `DARKSKYSITES_API_KEY`. The exact review branch’s existing Preview deployment workflow runs `scripts/configure-preview-dark-sky.mjs` with existing Cloudflare deployment credentials, sets only the encrypted Pages Preview binding plus the plain flag `DARKSKYSITES_PREVIEW_ENABLED=1`, verifies binding names/types and that production and unrelated Preview settings remain unchanged, and then deploys. Do not add the key to Production, VITE variables, git, screenshots, client code, or query strings.

Only /api/landing-review/light-pollution on Atlas preview subdomains accepts a GET for one selected city. The function rounds coordinates to 0.01° (approx. 1 km in latitude), sends the API key in the upstream request header, bounds fetch to 6s, rejects extra and malformed parameters and cross-origin browser requests, caches valid responses for 24h, coalesces same-coordinate requests and provides advisory per-isolate pacing. The provider's project-day quota and rate limit remain authoritative; this is a public preview endpoint, **not a global abuse limiter**. Do not open it to production traffic without access/rate-limit design and measured usage. No automatic retry of provider limit errors.

The provider models overhead sky brightness, not a meter reading, and coverage is normally unverified. Preserve source month, fallback, quality status and flags; suspected zero/no-data values are not valid darkness. Display linked Light Pollution Data by DarkSkySites.com attribution. Cloud and current illumination are independent. Bright city skies can still be suitable for Moon and bright planet observing.

Local fixture unit test: `node --test test/landing-light-pollution.test.mjs`. Local app build: `npm run build`. Actual authenticated provider integration requires the private Preview binding and real hosted smoke. This test does not call the provider or use paid requests.
