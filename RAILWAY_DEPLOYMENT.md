# Care Refrigeration on Railway

Use one Node 24 service and one persistent volume. The backend serves both the Vite build and the API. The service uses the Railway port. Railpack runs the build and starts Express via railway.json. Do not deploy this project as a static site.

## Before the first release

1. Review the latest public gallery and preserve any newly uploaded images before changing the existing service. The initial migration includes the six public gallery entries seen on 27 December 2026, including the Daikin split AC. New uploads, edits to visibility and enquiries live on the volume.
2. Rotate any previously published password or API key at its provider. Check the admin password and remove unused legacy Gmail settings after verifying Resend. Never copy the preview password to production.
3. Use an isolated staging environment with a separate volume and MAIL_DISABLED=1 for the first smoke test. Keep production domains on the existing service. Coordinate the release before updating main because Railway tracks that branch.
4. For each environment attach a volume at /data and use a single replica. Keep the volume outside /app. Set the variables below before activating the new build. The app checks for a matching RAILWAY_VOLUME_MOUNT_PATH and refuses to run on Railway without one. Avoid changing the mount or deploying an empty volume over existing records.
5. Confirm Railpack, Node 24, the repository root, the start command npm start and health check /healthz. Remove conflicting build or start overrides. Set RAILPACK_NO_SPA=1 if static site detection is enabled. Keep the existing public port mapping. Allow a maintenance window for volume-backed deployments.

## Service variables

| Name | Value |
| --- | --- |
| NODE_ENV | production |
| ADMIN_USERNAME | admin or a private username |
| ADMIN_PASSWORD | Unique random value with at least 16 characters |
| DATA_DIR | /data or omit to use the mount path supplied by Railway |
| TRUST_PROXY | 1 for the single Railway HTTPS proxy, automatically selected on Railway |
| RESEND_API_KEY | Private sending key from Resend |
| EMAIL_FROM | Sender on a domain verified by Resend |
| BUSINESS_EMAIL | Inbox monitored by the repair team |

Set MAIL_DISABLED=1 only for a preview. Remove it for production. No secret should have a VITE_ prefix. Store secrets in Railway, never in the repository. The server checks configuration at startup. It cannot verify sender ownership or delivery until mail is sent.

## Staging notifications

Use a separate service and volume. Set APP_MODE=staging. Set STAGING_INBOX and BUSINESS_EMAIL to the same approved test address. Set STAGING_PUBLIC=1 on the staging service to allow visitors to view the site and submit test bookings without a password. Admin access still requires the existing credentials at /admin.

For private previews, omit STAGING_PUBLIC and set STAGING_PASSWORD to a unique random password of at least 20 characters distinct from ADMIN_PASSWORD. Use the username `tester` at the browser prompt. Keep /healthz accessible for the Railway health check.

Keep MAIL_DISABLED=1 until ready to test delivery. With Resend configured, set MAIL_DISABLED=0 on staging and submit one booking with an email address. Both notifications go to the approved inbox and carry the [STAGING TEST] prefix. Match the reference in the inbox to the saved enquiry.

## Release checks

- Run npm ci, npm run lint and npm test locally. Use a reviewed commit or a clean deployment directory. Keep local databases, snapshots, demo records, logs and environment files out of the upload.
- Confirm /healthz returns 200, sign in over HTTPS, request a callback using approved test contact details, check the reference and note in the inbox, and verify gallery uploads and sign-out. Restart staging and confirm the enquiry and image persist. Admin sessions expire on restart.
- Verify real delivery with the business owner before launch. The optional command `node test-email.js --send` sends two emails to BUSINESS_EMAIL. Run only with permission. Sent indicates provider acceptance. Check the actual inbox and spam folder. Failed and Unknown require manual follow-up.
- If checks fail, stop the rollout. Keep a backup of the current volume before rollback. Older code may not record enquiries in SQLite. Do not restore an older snapshot over newer requests without reconciling them.

## Backups and restoration

The app creates an online SQLite snapshot on startup and checks hourly for a new UTC date. It retains seven daily files in /data/backups. These backups share the same volume as /data/enquiries.sqlite. Allow storage for the live database plus seven copies and a new temporary snapshot. Monitor disk space and logs for backup failures.

Enable scheduled Railway volume backups in the service Backups tab and maintain a separate restricted copy outside the volume. Snapshots contain private customer information. Test recovery on an isolated service with outbound email disabled.

To restore, stop writes, preserve the current database, copy a selected completed snapshot into an empty recovery volume as enquiries.sqlite, then start the isolated service. Check database integrity, recent references, private notes and gallery images. Reconcile requests received after the snapshot before switching production over.

## Search visibility and measurement

The build writes the homepage, nine service pages, structured data and sitemap using https://www.carerefrigeration.com as the canonical site. Check the public business details in config/business.ts before publishing. Staging and admin must remain excluded from indexing. Never submit the staging sitemap to Google.

For optional Search Console HTML verification, provide the production verification meta tag content as GOOGLE_SITE_VERIFICATION at build time and rebuild. The reporting dashboard is first-party. It works without Google Analytics credentials. The approved price list and warranty terms should be confirmed before replacing the quote request language.
