# Cloudflare release and recovery

[Production](https://www.carerefrigeration.com) uses the care-refrigeration Worker and its own D1 database. The original domain redirect Worker is independently managed in wrangler.redirect.json. Routine releases leave it alone.

## Production build

Cloudflare Workers Builds watches pushes to main and deploys each successful build to the production Worker. Check the commit's Cloudflare build status on GitHub and the active version under Deployments in the Cloudflare dashboard. The staging Worker has its own release process.

Use Node 24 and the committed lockfile. Production uses wrangler.json. Testing runs against temporary databases and mocked mail. The production build includes the public sitemap and robots.txt. The admin page stays excluded from indexing.

| Setting | Value |
| --- | --- |
| Repository | khannoor710/carerefrigeration |
| Production branch | main |
| Root | Repository root |
| Build command | npm run cf:ci |
| Deploy command | npx wrangler deploy --config wrangler.json |
| Non-production branch builds | Disabled |
| Node version | 24, set in .node-version |

The build runs lint, TypeScript, prerendering, tests and asset preparation. Only .worker-dist is uploaded as static content. Production secrets stay in Cloudflare. Do not place secrets in GitHub source, the build environment, Vite variables or a committed file. Preserve ADMIN_USERNAME, ADMIN_PASSWORD, RESEND_API_KEY, EMAIL_FROM and BUSINESS_EMAIL in the live Worker. STAGING_INBOX belongs only on staging. Set the sender to a verified domain.

Run `npm ci` and `npm run cf:check` locally before merging. This checks both release packages without changing either environment. For local Worker development use [staging instructions](CLOUDFLARE_STAGING.md).

## Schema changes and backups

Apply backwards-compatible schema additions to production before merging code that requires them. Keep production database writes separate from ordinary code deployments. Never copy staging data to production. Review pending migrations and test them on a private copy of the current export first.

```sh
umask 077
mkdir -p backups
npx wrangler d1 export DB --remote --config wrangler.json --output "backups/care-$(date -u +%Y%m%dT%H%M%SZ).sql"
npx wrangler d1 migrations list DB --remote --config wrangler.json
npx wrangler d1 migrations apply DB --remote --config wrangler.json
```

Exports include customer information and session records. Restrict access and keep encrypted copies off the deployment host. Verify integrity and foreign keys after any restore. Revoke restored sessions.

## Verification and rollback

- Match the deployed Worker version with the approved Git commit. Check /healthz and /api/booking-options. The production flags should show email enabled and staging false. The home page should have no test banner. Check the sitemap, gallery, all service pages, canonical links and /admin.
- Confirm that private endpoints return 401 before login and after sign-out. Verify the existing enquiries, gallery and visit history. Do not send test bookings to real customers.
- Customer booking confirmations go to the submitted email when provided. The business inbox receives the job notification. Production reserves up to 90 sends per UTC day. Check saved bookings even when mail fails. The five-minute scheduler handles cleanup and reminder previews. It cannot send production reminder email or WhatsApp messages.
- If release checks fail, restore the last known good production Worker version in Cloudflare. Verify the custom domain, runtime secrets, scheduled triggers and DB binding. Keep additive D1 changes in place and preserve incoming bookings. Correct or revert the affected commit on main before another deployment. Use database recovery only after reconciling any new writes.
- For an emergency manual release of an approved main commit, run `npm ci` and `npm run cf:release` from a clean checkout with Wrangler authenticated to the owner account.
