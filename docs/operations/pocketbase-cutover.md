# Shared PocketBase cutover

Atlas's production web build, scheduled jobs, media worker, and iOS release target `https://signal-k-pocketbase.fly.dev`. The backend and its schema are deployed from `Signal-K/tickets-please`. The web Clerk publishable key and the backend's Atlas Clerk secret and issuer must remain the existing Atlas values.

Before deploying these configuration changes:

1. Take and verify fresh backups of the old shared instance, the destination, and Atlas billing. The tickets-please backup workflow backs up the destination and billing separately. Preserve the old shared instance backup too.
2. Compare the old and destination schemas and migration history. The tickets-please Atlas migration manifest does not account for every file in `pocketbase/migrations/`; inspect the deployed schema and corresponding Go migrations before porting any missing schema. Do not blindly replay migrations that create existing collections or replace existing fields.
3. Reconcile Atlas users, records and PocketBase files with the tickets-please PocketBase merge workflow. Its plan reports missing collections, old-only columns and unique conflicts; resolve these before restoring. The workflow merges all shared and Landnam data and restores a whole database, so coordinate writes across all applications, not just Atlas. Quiesce writes during the final backup, merge and restore to avoid losing writes, and retain the pre-merge backups. R2 media remains in the existing bucket.
4. Verify destination Clerk configuration without exposing secrets. Test an existing Atlas account's Clerk exchange, record ownership and reads/writes, attachments, media worker, notifications and billing token validation. Verify unauthenticated public reads and app-specific custom endpoints. Existing PocketBase tokens may need a fresh Clerk exchange if signing keys differ.
5. Deploy the media worker with its updated `POCKETBASE_URL`, then deploy the web build and scheduled workflows together after reconciliation; release iOS separately. Check that Atlas billing validates against the same destination. Confirm production traffic and record writes use the destination before resuming normal writes.

The checked-in merge workflow currently defaults to `plan`; a successful plan does not restore data. Do not restore an older backup over a live destination without reconciling intervening writes. Rollback requires coordinating writes and reconciling any records created after cutover before switching endpoints back.

The staging workflow deploys the cycle branch as the `staging` Cloudflare Pages preview. The deployment log reports its URL. It uses the Atlas Clerk publishable key and the live shared PocketBase; all writes affect that shared database. It uses PocketBase file uploads instead of the production media worker. A custom staging domain and Clerk authorization for that domain must be configured separately if the Pages preview host cannot use the live Clerk instance.
