# Care Refrigeration administration

Use Node 24 and run `npm ci` followed by `npm run dev:all`. Open http://127.0.0.1:5173/admin. Set ADMIN_USERNAME (defaults to admin) and ADMIN_PASSWORD (unique random secret of at least 16 characters) in .env.local. Restart the server after changes. There is no default password. Never use a VITE_ prefix for secrets. Rotate previously published credentials.

The inbox lists new requests first by creation time. Search by reference, name, service, phone or issue. Open a request to call, add private notes or change its status. Save before switching requests, filtering or refreshing. Refresh pulls in new requests. If someone else updated a request, copy your notes before refreshing and reconcile the changes.

A reference confirms a saved enquiry. Arrange the appointment separately. Mail status shows provider acceptance, not final delivery. Check the inbox even if emails fail. Unknown means a send was interrupted. Contact customers directly when needed.

## Cloudflare hosting

See [Workers deployment and recovery](CLOUDFLARE.md). D1 stores enquiries, gallery uploads, login sessions and limits. Sign out on shared devices. Login expires after eight hours. Check for email failures and quota warnings in the inbox every day.

## Legacy Express hosting

Use one server instance with Node 24, HTTPS and NODE_ENV=production. Set TRUST_PROXY=1 only behind one trusted reverse proxy that overwrites forwarded headers. Set DATA_DIR to a private persistent volume outside the project and web roots. Default storage is ~/.local/share/care-refrigeration/enquiries.sqlite. Back up using SQLite backup tooling and restrict access to customer data. Gallery uploads and their metadata share the SQLite database. See [Railway backups and restoration](RAILWAY_DEPLOYMENT.md). Sessions and request limits are in memory and restart with the server. Sign out on shared devices. Sessions expire after eight hours.

Configure BUSINESS_EMAIL and Resend or SMTP credentials on the server. Test real delivery before launch. Run `npm test` for isolated checks without email delivery.
