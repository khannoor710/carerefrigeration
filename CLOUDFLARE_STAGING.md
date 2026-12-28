# Cloudflare staging

[Preview](https://care-refrigeration-staging.khannoor710.workers.dev/) · [Admin](https://care-refrigeration-staging.khannoor710.workers.dev/admin)

Use the existing staging admin login. The site is public for sample data and requests search engines to skip it. Use wrangler.staging.json to target the staging Worker and its separate D1 database. It has no custom-domain routes or production bindings. Keep the production Worker, its secrets and its database separate.

## Develop and test

Use Node 24. Create a private, ignored `.dev.vars` file with ADMIN_USERNAME and a unique ADMIN_PASSWORD of at least 16 characters. Local delivery defaults to disabled. Use synthetic data.

```sh
npm ci
npm run lint
npm test
npm run cf:check
npm run cf:dev
```

Restart the preview after rebuilding the assets. Use Wrangler's local scheduled-event tester to invoke the reminder check. The D1 integration test runs against a disposable local database with mocked mail.

## Release

- Confirm the Worker and database are both named `care-refrigeration-staging`. Check the D1 ID against the account and confirm there are no routes. Verify the active Worker version and back up D1 outside the checkout before schema changes. Treat database exports as private customer information.
- Keep the six secrets ADMIN_USERNAME, ADMIN_PASSWORD, RESEND_API_KEY, EMAIL_FROM, STAGING_INBOX and BUSINESS_EMAIL on the staging Worker. The two inbox variables must equal the same approved test address. Validate their values privately before enabling email. Never put them in either Wrangler configuration or client code.
- Review and apply only pending migrations. Build from a tested staging checkout. The release below enables the existing staging secrets. Use MAIL_DISABLED:1 to prevent all outbound mail.

```sh
npx wrangler d1 migrations list DB --config wrangler.staging.json --remote
npx wrangler d1 migrations apply DB --config wrangler.staging.json --remote
npm run cf:check
npx wrangler deploy --config wrangler.staging.json --var APP_MODE:staging --var MAIL_DISABLED:0
```

Check /healthz, /api/booking-options, the six gallery images and the ten public pages. Confirm private API requests return 401 before sign-in and after sign-out. Check a sample booking, including its reference, both notification statuses, previous enquiries, contact settings and technician scheduling.

## Data and scheduled tasks

The one-time transfer merged the Railway staging snapshot into the older Cloudflare staging database. It retained both original enquiries, source activity and the reminder ledger. Six default gallery images ship as static assets. The transfer excluded sessions, rate-limit buckets and credentials. Do not repeat the import against the migrated database. The offline converter in scripts/staging-transfer.js expects a pre-migration export and an empty operations schema after applying the second migration. It stops on incompatible galleries, large attachments or active delivery settings.

A [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) runs every five minutes. Check **Retention** for the last successful run. A new schedule can take up to 15 minutes to propagate. Rescheduling or cancelling updates eligibility. D1 checks for conflicting writes in an [atomic batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) and claims one email per reminder key. Only approved staging email is possible. WhatsApp stays in preview. The Worker removes expired photos and prunes activity older than 90 days.

## Rollback

The standalone service under scripts/railway-staging serves the original Railway staging URL after cutover. It redirects page visits and rejects writes. It never opens the mounted database. Retain the Railway volume until rollback is no longer needed.

For a Worker regression, revert the staging Worker version and check its secrets and Cron settings separately. Prefer a forward fix for data changes. Before any switch back to Railway, pause the Cloudflare schedule, disable mail, save an updated D1 export and reconcile all new enquiries, attachments, changes and delivery keys with the saved volume. Test the Phase 5 release with outbound mail disabled first. Never run both mail schedulers against copies of the same records.
