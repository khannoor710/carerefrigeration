import { randomUUID } from 'node:crypto';
import { buildSchedule } from './reminderRules.js';
import { day, todayIST } from './maintenance.js';
import { staging, mailDisabled } from './loadEnv.js';

export function mailMode() {
  if (mailDisabled || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return 'Preview';
  if (
    staging &&
    process.env.STAGING_INBOX &&
    process.env.STAGING_INBOX === process.env.BUSINESS_EMAIL
  )
    return 'Test inbox';
  return 'Preview';
}

// Recompute from authoritative records, so cancellations, renewals, opt-outs and
// rescheduled visits do not leave stale outbound jobs behind.
export function schedule(db, now = Date.now()) {
  const clients = db
    .prepare(
      `SELECT e.ref,e.status,e.visitAt,e.completedAt,e.phone,e.email,coalesce(p.enabled,0) AS enabled
 FROM enquiries e LEFT JOIN contact_preferences p ON p.ref=e.ref`
    )
    .all();

  const contracts = db
    .prepare('SELECT * FROM contracts WHERE cancelled=0 AND ends>=?')
    .all(todayIST(now));
  return buildSchedule(clients, contracts, now);
}

export function reminderService(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS reminder_log(
 key TEXT NOT NULL, channel TEXT NOT NULL, ref TEXT NOT NULL, kind TEXT NOT NULL,
 status TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 1,
 firstTry INTEGER NOT NULL, PRIMARY KEY(key,channel));
 CREATE INDEX IF NOT EXISTS reminder_date ON reminder_log(at);`);
  const find = db.prepare('SELECT * FROM reminder_log WHERE key=? AND channel=?');
  const retryable = (log, now) =>
    log.status === 'Retry' &&
    log.attempts < 3 &&
    now - log.at >= 15 * 60000 &&
    now - log.firstTry < 23 * 3600000;
  const record = db.prepare(
    `INSERT INTO reminder_log(key,channel,ref,kind,status,body,at,firstTry) VALUES(?,?,?,?,?,?,?,?)`
  );
  const finish = db.prepare(
    "UPDATE reminder_log SET status=?,at=? WHERE key=? AND channel='Email'"
  );
  function preview(item, now) {
    if (!find.get(item.key, 'WhatsApp'))
      record.run(item.key, 'WhatsApp', item.ref, item.kind, 'Preview', item.text, now, now);
  }
  async function deliver(item, now) {
    if (!item.enabled || mailMode() !== 'Test inbox') return;
    const existing = find.get(item.key, 'Email');
    if (existing && !retryable(existing, now)) return;
    const count = db
      .prepare("SELECT COUNT(*) AS n FROM reminder_log WHERE channel='Email' AND firstTry>?")
      .get(now - day);
    if (!existing && count.n >= 20) return;
    const body = existing?.body || item.text;
    if (existing)
      db.prepare(
        "UPDATE reminder_log SET attempts=attempts+1,status='Sending',at=? WHERE key=? AND channel='Email'"
      ).run(now, item.key);
    else record.run(item.key, 'Email', item.ref, item.kind, 'Sending', body, now, now);
    // Always send to the server-configured test inbox, never a form or API value.
    let result = 'Retry';
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'care-stage/' + item.key,
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [process.env.STAGING_INBOX],
          subject: '[STAGING TEST] ' + item.kind + ' · ' + item.ref,
          text: 'Test only. No service or visit has been arranged.\n\n' + body,
        }),
      });
      if (r.ok && (await r.json()).id) result = 'Accepted';
      else if (r.status < 500 && r.status !== 429) result = 'Failed';
    } catch {
      /* Leave a transient error eligible for a bounded retry with the same key. */
    }
    if (
      result === 'Retry' &&
      (item.kind === 'Reminder test' || find.get(item.key, 'Email').attempts >= 3)
    )
      result = 'Failed';
    finish.run(result, now, item.key);
  }
  function list(now = Date.now()) {
    const next = schedule(db, now).map(item => {
      const log = find.get(item.key, 'Email');
      return {
        ...item,
        emailStatus:
          log?.status || (!item.enabled ? 'Off' : mailMode() === 'Preview' ? 'Preview' : 'Queued'),
      };
    });
    return {
      mode: mailMode(),
      next,
      history: db
        .prepare(
          'SELECT ref,channel,kind,at,status,body FROM reminder_log ORDER BY at DESC,rowid DESC LIMIT 100'
        )
        .all(),
    };
  }
  let running = false;
  async function tick(now = Date.now()) {
    if (running) return;
    running = true;
    try {
      db.prepare("UPDATE reminder_log SET status='Retry' WHERE status='Sending' AND at<?").run(
        now - 5 * 60000
      );
      db.prepare(
        "UPDATE reminder_log SET status='Failed' WHERE status='Retry' AND (firstTry<=? OR attempts>=3 OR kind='Reminder test')"
      ).run(now - 23 * 3600000);
      const pending = [];
      for (const candidate of schedule(db, now)) {
        if (candidate.due > now) break;
        preview(candidate, now);
        if (candidate.enabled && mailMode() === 'Test inbox') {
          const log = find.get(candidate.key, 'Email');
          if (!log || retryable(log, now)) pending.push(candidate.key);
        }
      }
      // Re-check only outbound emails after each asynchronous provider call.
      for (const key of pending.slice(0, 20)) {
        const item = schedule(db, now).find(e => e.key === key);
        if (!item || item.due > now) continue;
        await deliver(item, now);
      }
    } finally {
      running = false;
    }
  }
  async function test() {
    if (mailMode() !== 'Test inbox') return false;
    const now = Date.now();
    if (
      db.prepare("SELECT 1 FROM reminder_log WHERE kind='Reminder test' AND at>?").get(now - 60000)
    )
      return false;
    const item = {
      key: 'test/' + randomUUID(),
      ref: 'DEMO',
      kind: 'Reminder test',
      enabled: true,
      text: 'Care Refrigeration · Your sample annual maintenance plan is due for renewal. This is a demonstration only.',
    };
    preview(item, now);
    await deliver(item, now);
    return find.get(item.key, 'Email')?.status || 'Limit reached';
  }
  return { tick, list, test };
}
