import { day, todayIST } from '../maintenance.js';
import { buildSchedule } from '../reminderRules.js';
import { mailReady, reserve } from './booking.js';
import { json, error } from './common.js';
import { all, first, statement } from './store.js';

const testMail = env => env.APP_MODE === 'staging' && mailReady(env);
async function agenda(db, now) {
  const [state, clients, contracts, ledger] = await db.batch([
    db.prepare('SELECT revision,lastTick FROM admin_state WHERE id=1'),
    db.prepare(
      'SELECT e.ref,e.status,e.visitAt,e.completedAt,e.phone,e.email,coalesce(p.enabled,0) AS enabled FROM enquiries e LEFT JOIN contact_preferences p ON p.ref=e.ref'
    ),
    statement(db, 'SELECT * FROM contracts WHERE cancelled=0 AND ends>=?', todayIST(now)),
    db.prepare("SELECT key,status FROM reminder_log WHERE channel='Email'"),
  ]);
  return {
    ...state.results[0],
    items: buildSchedule(clients.results, contracts.results, now),
    emails: new Map(ledger.results.map(r => [r.key, r.status])),
  };
}
export async function reminderList(env) {
  const { items, emails, lastTick } = await agenda(env.DB, Date.now());
  const mode = testMail(env) ? 'Test inbox' : 'Preview';
  const next = items.map(item => ({
    ...item,
    emailStatus:
      emails.get(item.key) || (!item.enabled ? 'Off' : mode === 'Preview' ? 'Preview' : 'Queued'),
  }));
  const history = await all(
    env.DB,
    'SELECT ref,channel,kind,at,status,body FROM reminder_log ORDER BY at DESC,rowid DESC LIMIT 100'
  );
  return { next, history, mode, lastTick };
}
function preview(db, item, now, revision) {
  return statement(
    db,
    `INSERT OR IGNORE INTO reminder_log(key,channel,ref,kind,status,body,at,firstTry)
 SELECT ?,'WhatsApp',?,?,'Preview',?,?,? FROM admin_state WHERE id=1 AND revision=?`,
    item.key,
    item.ref,
    item.kind,
    item.text,
    now,
    now,
    revision
  );
}
async function deliver(env, item, now, revision) {
  if (!testMail(env) || !item.enabled) return;
  const db = env.DB;
  // Atomically take a lease against the exact schedule revision. Overlapping
  // cron invocations cannot claim the same message or exceed the daily cap.
  const row = await first(
    db,
    `INSERT INTO reminder_log(key,channel,ref,kind,status,body,at,firstTry)
 SELECT ?,'Email',?,?,'Sending',?,?,? FROM admin_state WHERE id=1 AND revision=?
 AND ((SELECT count(*) FROM reminder_log WHERE channel='Email' AND firstTry>?)<20
 OR EXISTS(SELECT 1 FROM reminder_log WHERE channel='Email' AND key=?))
 ON CONFLICT(key,channel) DO UPDATE SET status='Sending',attempts=attempts+1,at=excluded.at
 WHERE status='Retry' AND attempts<3 AND at<=CASE WHEN attempts=1 THEN ? ELSE ? END AND firstTry>? RETURNING body,attempts`,
    item.key,
    item.ref,
    item.kind,
    item.text,
    now,
    now,
    revision,
    now - day,
    item.key,
    now - 4 * 60000,
    now - 15 * 60000,
    now - 23 * 3600000
  );
  if (!row) return;
  let status = 'Retry';
  try {
    if (await reserve(env)) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        // The Worker compatibility date predates redirect: error. Reject 3xx below.
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + env.RESEND_API_KEY,
          'Idempotency-Key': 'care-stage/' + item.key,
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [env.STAGING_INBOX],
          subject: '[STAGING TEST] ' + item.kind + ' · ' + item.ref,
          text: 'Test only. No service or visit has been arranged.\n\n' + row.body,
        }),
      });
      if (res.ok && (await res.json()).id) status = 'Accepted';
      else if (res.status < 500 && res.status !== 429) status = 'Failed';
    }
  } catch {
    /* Retry transient errors only within the same idempotency window. */
  }
  if (status === 'Retry' && (row.attempts >= 3 || item.kind === 'Reminder test')) status = 'Failed';
  await statement(
    db,
    "UPDATE reminder_log SET status=? WHERE key=? AND channel='Email' AND attempts=?",
    status,
    item.key,
    row.attempts
  ).run();
  return status;
}
export async function tick(env, now = Date.now()) {
  if (!['production', 'staging'].includes(env.APP_MODE)) throw Error('Unknown environment');
  const db = env.DB;
  await db.batch([
    db.prepare(
      "UPDATE enquiries SET photo=NULL WHERE photo IS NOT NULL AND created < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')"
    ),
    db.prepare("DELETE FROM activity WHERE day < date('now','+330 minutes','-90 days')"),
    statement(
      db,
      "UPDATE reminder_log SET status='Retry' WHERE status='Sending' AND at<?",
      now - 300000
    ),
    statement(
      db,
      "UPDATE reminder_log SET status='Failed' WHERE status='Retry' AND (firstTry<=? OR attempts>=3 OR kind='Reminder test')",
      now - 23 * 3600000
    ),
  ]);
  const { items, emails, revision } = await agenda(db, now);
  const due = items.filter(x => x.due <= now);
  for (let i = 0; i < due.length; i += 50)
    await db.batch(due.slice(i, i + 50).map(x => preview(db, x, now, revision)));
  const pending = due.filter(
    x => x.enabled && (!emails.has(x.key) || emails.get(x.key) === 'Retry')
  );
  for (const item of pending.slice(0, 20)) {
    if (item.until > Date.now()) await deliver(env, item, now, revision);
  }
  await statement(db, 'UPDATE admin_state SET lastTick=? WHERE id=1', now).run();
}
export async function testReminder(env) {
  if (!testMail(env)) return error(409, 'Staging email disabled.');
  const now = Date.now();
  const { revision } = await first(env.DB, 'SELECT revision FROM admin_state WHERE id=1');
  const item = {
    key: 'test/' + crypto.randomUUID(),
    ref: 'DEMO',
    kind: 'Reminder test',
    enabled: true,
    text: 'Care Refrigeration · Your sample annual maintenance plan is due for renewal. This is a demonstration only.',
  };
  const result = await statement(
    env.DB,
    `INSERT INTO limits VALUES('demo-reminder',?,1) ON CONFLICT(bucket) DO UPDATE SET expires=excluded.expires WHERE expires<=? RETURNING hits`,
    now + 60000,
    now
  ).first();
  if (!result) return error(409, 'Please wait one minute before testing again.');
  await preview(env.DB, item, now, revision).run();
  return json({
    status: (await deliver(env, item, now, revision)) || 'Limit reached or schedule changed',
  });
}
