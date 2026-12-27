# Care Refrigeration administration

Use Node 24 and run `npm ci` followed by `npm run dev:all`. Open http://127.0.0.1:5173/admin. Set ADMIN_USERNAME (defaults to admin) and ADMIN_PASSWORD (unique random secret of at least 16 characters) in .env.local. Restart the server after changes. There is no default password. Never use a VITE_ prefix for secrets. Rotate previously published credentials.

The inbox lists new requests first by creation time. Search by reference, name, service, phone or issue. Open a request to call, add private notes or change its status. Save before switching requests, filtering or refreshing. Refresh pulls in new requests. If someone else updated a request, copy your notes before refreshing and reconcile the changes.

A reference confirms a saved enquiry. Arrange the appointment separately. Mail status shows provider acceptance, not final delivery. Check the inbox even if emails fail. Unknown means a send was interrupted. Contact customers directly when needed.

## Railway hosting

Use one server instance with Node 24, HTTPS and NODE_ENV=production. Set TRUST_PROXY=1 only behind one trusted reverse proxy that overwrites forwarded headers. Set DATA_DIR to a private persistent volume outside the project and web roots. Default storage is ~/.local/share/care-refrigeration/enquiries.sqlite. Back up using SQLite backup tooling and restrict access to customer data. Gallery uploads and their metadata share the SQLite database. See [Railway backups and restoration](RAILWAY_DEPLOYMENT.md). Sessions and request limits are in memory and restart with the server. Sign out on shared devices. Sessions expire after eight hours.

Configure BUSINESS_EMAIL and Resend or SMTP credentials on the server. Test real delivery before launch. Run `npm test` for isolated checks without email delivery.

## Insights and callbacks

Open Insights to view the last 30 Mumbai calendar days. Clicks measure people tapping links, including repeat taps. An enquiry counts once when the server saves it. Completion rate is completed requests divided by all requests created in the period. Enter whole rupees collected in the enquiry editor. Revenue includes recorded amounts from completed requests, grouped by enquiry date and source. Changes appear when reopening Insights. This report does not reconcile payments or verify that a call connected.

A customer’s requested date and time are preferences. Confirm a visit before setting Scheduled. The WhatsApp action prepares a message for review. Only use it for legitimate enquiries. Staging may contain fictitious numbers and should never be used for customer follow-up.

Photos are accessible to signed-in staff for up to 30 days. The server removes expired photos on startup, when opening Insights and during periodic checks on booking traffic. Backups can retain earlier copies. The 20 MiB attachment budget leaves space for seven daily database snapshots on a small volume. If full, requests can still be saved without attachments.

The website counts approved events by day, channel and page. It stores a channel label in the current browser tab and saves it with the enquiry. It does not save raw referrer URLs or campaign parameters. A Google Business Profile website URL can use `?utm_source=gbp` for Maps attribution. Unmarked visits may appear as direct or referral traffic. Only point the listing to a production URL.

## Dispatch and customer records

1. Add names in **Technicians**. Use unique names to distinguish people. The roster has no login credentials. Archiving is reversible and retains past assignments. Reassign or close open work first.
2. In **Enquiries**, select an assignee and save to allocate the job. The customer's requested time is a preference. Once a visit is agreed, enter the appointment time and duration. This selects Scheduled. The server checks for overlap with that technician's other scheduled visits, including across midnight. Changing the time reschedules the job. Clearing the visit returns it to Contacted. Completed and cancelled requests leave the active schedule.
3. In **Schedule**, select a date or all scheduled visits, filter by technician, and open a visit to edit it. Previously scheduled records without confirmed details are listed separately. All dates and times use India Standard Time.
4. Set a reminder and optional note on an enquiry and save. **Follow-ups** shows one pending reminder per request, ordered by time. Snooze moves the reminder one hour forward from the later of now or its scheduled time. Done closes the reminder without changing job status. Completion permits an after-service reminder. Cancellation closes it. The due count updates every 30 seconds in the open dashboard and when returning to the tab. Reminders do not send messages or wake a closed browser.
5. Open **Service history** in an enquiry to see requests linked by normalized phone number. Verify names on shared numbers. Expand a record to see the job, technician, notes, collected amount and changes since the dispatch upgrade. Older records show the stored details without invented historical events. Notes and their previous saved versions are private to administrators.

The dashboard preserves unsaved edits during background refresh. When another admin has already saved a new version, copy your changes, refresh, then reconcile before trying again. The history and roster share the same private SQLite backup policy as enquiries.
