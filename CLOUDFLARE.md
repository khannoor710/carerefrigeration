# Care Refrigeration on Workers Free

The site uses React and Vite, a Worker API, one D1 database per environment and the Resend HTTPS API. The original Express service and Railway configuration are kept for rollback. Do not push the migration to main while Railway watches it.

## Local checks

Use Node 24 and npm ci. Run the following from the repository root.

```sh
npm run lint
npm test
npm run cf:check
npm run cf:dev
```

The test suite uses isolated databases and mocked email. The two Wrangler dry runs use synthetic secrets. Local Wrangler uses the preview database only. To sign in locally, put a disposable ADMIN_USERNAME and ADMIN_PASSWORD of at least 16 characters in .dev.vars. Local email is disabled. Do not copy production secrets into a preview.

## Release

1. Verify the selected Cloudflare account is on Workers Free and Resend is on Free. Do not enable paid add-ons or automatic upgrades. Use `npx wrangler login` and `npx wrangler whoami` to authenticate and check account selection. If multiple accounts are available, set CLOUDFLARE_ACCOUNT_ID explicitly.
2. Use separate private files .dev.vars.staging and .dev.vars.production with mode 600. Each takes ADMIN_USERNAME and a different random ADMIN_PASSWORD of at least 16 characters. Staging needs a separate STAGING_PASSWORD of at least 20 printable ASCII characters. Production needs RESEND_API_KEY, EMAIL_FROM on the verified domain and BUSINESS_EMAIL. Use single quotes for values containing spaces or #. No VITE_ secrets. Railway's connected app lists keys but redacts values. A new sending-only Resend key can coexist with the Railway key.
3. Run `npm run cf:release -- staging`. This lints, builds, tests, prepares only public assets, creates or reuses care-refrigeration-staging in D1, applies migrations and deploys to workers.dev. Staging requires HTTP Basic username tester and STAGING_PASSWORD even for static assets. Only /healthz is public. Staging saves test requests with mail disabled. Never enter customer data here.
4. Verify HTTPS, /healthz, homepage, all service choices, callback and AMC forms, /admin, statuses, private notes, duplicate submission, gallery upload and deletion, sign-out and persistence across a second staging deployment. Check the booking reference matches the inbox.
5. Run `npm run cf:release -- production` for the production D1 database and Worker. This updates the live www.carerefrigeration.com custom domain and the production workers.dev endpoint. Both send real mail. Verify /healthz, /api/booking-options, the public gallery, the homepage and /admin. Submit a booking only with explicit permission to send mail. Sent means provider acceptance. Check delivery separately.
6. The redirect Worker deploys separately via `npx wrangler deploy --config wrangler.redirect.json`. Keep the apex records proxied and www bound to the production Worker. Verify that both apex protocols and HTTP www redirect to HTTPS www with the original path and query intact. HTTPS www must serve the application directly.
7. GoDaddy is the registrar and Cloudflare is authoritative for DNS. Preserve the send MX and TXT, resend._domainkey TXT, _dmarc TXT and DNS-only _domainconnect CNAME. Compare future changes against the live zone. The archived GoDaddy export predates the Worker binding.

## Rollback and recovery

Prefer reverting to a known good Worker version. During propagation only, if Railway is still healthy and owns the custom hostname, an emergency fallback is to detach the Worker custom domain and restore the backed-up www Railway CNAME (TTL 3600). Suspend production releases and the Railway retirement check during fallback. Never point DNS to a retired Railway hostname. Preserve D1 entries received since launch and reconcile the inbox before retrying. Never restore a stale snapshot over active requests.

Cloudflare Free provides [seven days of D1 Time Travel](https://developers.cloudflare.com/d1/platform/limits/). Also make private exports and test recovery separately. After an actual production release, use the generated configuration with the real database ID.

```sh
umask 077
mkdir -p backups
npx wrangler d1 export DB --remote --config .wrangler/production.json --output "backups/care-$(date -u +%Y%m%dT%H%M%SZ).sql"
```

Exports contain private customer and session data. Keep restricted copies off the deployment host. Clear sessions in any restored database. Do not commit, publish or serve backups.

## Cost and continuity

- Serve public files directly through the asset binding. The [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) include 100,000 dynamic requests a day and 10 ms CPU per invocation. Local builds do not consume hosted build minutes.
- [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) allows 5 million rows read and 100,000 rows written daily, shared across the account. Each database holds up to 500 MB. Default photos are static. Browser-resized uploads use D1 with a 1.5 MB file limit and a combined upload cap of 350 MB to reserve space for enquiries. Review usage regularly. Quota exhaustion can interrupt service. The static phone and WhatsApp links remain independent of D1.
- Production reserves a maximum of 90 messages a UTC day in D1, at most 2,790 in 31 days. With two emails each, 45 bookings can use that allowance. The business email is attempted first for each booking. Other sites, Railway and incoming mail can consume the same [Resend allowance](https://resend.com/docs/knowledge-base/resend-sending-limits). Check the admin inbox daily even if no notifications arrive. Follow up on Quota reached, Rate limited, Failed, Unknown or Not configured manually. The cap is per production database, so preserve mail_usage across recovery.
