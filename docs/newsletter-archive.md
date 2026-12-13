# Atlas Week Ahead archive

Both `/app/newsletter` (from Feed) and iOS (Tonight → Atlas Week Ahead) read
`public/newsletter/archive-v1.json`. Cloudflare Pages serves it under
`/newsletter/archive-v1.json`. Release that web asset before distributing the
native version. No account, subscription check or editorial service credentials
are involved.

To add an issue, add the approved **public editorial copy** as plain-text
sections in the archive, after its publication. Do not add drafts (the file is
public), personalized email, subscriber metadata, unsubscribe or tracking
URLs, Resend template syntax, images from personalized emails, or raw HTML.
Use public HTTPS reference links. The `published` date is UTC and also serves
as the stable issue slug. City outlooks may use five-column `forecast` rows:
date, sunrise/sunset, moon, cloud, and verdict. Keep archived forecasts as
published rather than rewriting them when their forecasts expire.

Run `node --test test/newsletter-archive.test.mjs` before releasing the web
asset. A new issue needs a web content deployment, not an iOS update. Moving
publication to the planned PocketBase articles collection, or adding curated
equipment/hemisphere variants and Sky Event embeds, is separate follow-up.

## Delivery preferences and in-app alerts

The reader is free to browse, but choosing **In-app notifications** or an
**Email subscription** requires an Atlas account. The channels are
independent; both are off unless chosen here (an existing email subscriber
is left alone until they expressly make an email choice).

- Install the migration and the two PocketBase hooks on the shared backend
  through the existing reviewed backend release flow. The three collections
  are closed to direct client access. A user can only see or change their
  own choices through the authenticated routes. Existing archive content
  stays readable if the settings endpoint is temporarily unavailable.
- Configure `ATLAS_NEWSLETTER_RESEND_API_KEY` **only** in the PocketBase
  secret store. Use a Resend key permitted to manage contacts and membership.
  The worker handles one pending preference per minute and never sends a
  broadcast. Missing credentials leave choices pending; provider failures
  are surfaced with explicit retry. Check pending/error opt-outs before
  sending a broadcast. An opted-out/global-suppressed contact is never
  globally resubscribed. Atlas removal is scoped to the existing Atlas
  Newsletter segment. A new account email never inherits the old address’s
  consent; verify it and choose again. Changing email does not itself
  unsubscribe the former address at the provider.
- **After the public web archive is deployed and checked**, call
  `POST /atlas/newsletter/announce` as a PocketBase superuser with
  `{"slug":"YYYY-MM-DD"}` on the issue’s UTC publication date. The endpoint
  checks the same public archive URL the app reads, rejects unlisted or
  historical issues and records the event once for that slug. Only users
  who opted in before the event see it. They get a badge in Feed/Tonight
  and a mark-as-read inbox in the reader. No old edition is announced
  automatically. This is **in-app only**, not APNs or browser push; OS
  permission never gates the in-app inbox.

Isolation test (uses a disposable database and mock Resend/archive with
no provider or production access):

```sh
node scripts/test-newsletter-pocketbase.mjs /path/to/pocketbase
```
