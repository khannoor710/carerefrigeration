import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { annualEnd, localDay, todayIST, day, afterDays } from '../maintenance.js';

test('Coverage includes leap days and follows Mumbai midnight', () => {
  assert.equal(annualEnd('2024-02-29'), '2025-02-28');
  assert.equal(annualEnd('2023-04-01'), '2024-03-31');
  assert.equal(todayIST(Date.parse('2027-02-01T18:30Z')), '2027-02-02');
});
test('Private AMC operations and retention reminders use only the approved staging email', async t => {
  const inbox = 'staging@example.test';
  Object.assign(process.env, {
    ADMIN_PASSWORD: randomUUID(),
    APP_MODE: 'staging',
    STAGING_PUBLIC: '1',
    STAGING_INBOX: inbox,
    BUSINESS_EMAIL: inbox,
    RESEND_API_KEY: 're_example',
    EMAIL_FROM: 'sender@example.test',
    MAIL_DISABLED: '0',
    NODE_ENV: 'test',
  });
  const db = new DatabaseSync(':memory:');
  const { setup } = await import('../enquiries.js');
  const app = express();
  app.use(express.json());
  const reminders = setup(app, db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const call = globalThis.fetch;
  const sent = [];
  let fail = false;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    sent.push({ url, body: JSON.parse(opts.body), key: opts.headers['Idempotency-Key'] });
    return fail ? new Response('', { status: 503 }) : Response.json({ id: randomUUID() });
  });
  let cookie = '';
  async function request(path, body, method = body ? 'POST' : 'GET', status = 200) {
    const url =
      'http://127.0.0.1:' +
      server.address().port +
      '/api/admin/' +
      (path === 'login' ? path : 'maintenance' + path);
    const res = await call(url, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, method + ' ' + path);
    if (path === 'login') cookie = res.headers.get('set-cookie').split(';')[0];
    return res.headers.get('content-type')?.includes('json') ? res.json() : null;
  }
  const today = todayIST();
  const now = localDay(today);
  const date = n => afterDays(today, n);
  const insert = db.prepare(
    "INSERT INTO enquiries (ref,requestKey,created,name,phone,email,appliance,issue,status,completedAt) VALUES(?,?,?,'Sample','9000000000','customer@example.test','AC','private fault','Completed',?)"
  );
  insert.run('A', 'A', today, now - 181 * day);
  await request('', undefined, 'GET', 401);
  await request('/test', {}, 'POST', 401);
  await request('/contracts', {}, 'POST', 401);
  await request('login', { username: 'admin', password: process.env.ADMIN_PASSWORD });
  assert.equal(reminders.list(now).next[0].kind, 'Service check-in');
  insert.run('B', 'B', today, now - 190 * day);
  db.exec("UPDATE enquiries SET status='New',completedAt=NULL WHERE ref='B'");
  assert.equal(reminders.list(now).next.length, 0);
  db.exec("UPDATE enquiries SET status='Cancelled' WHERE ref='B'");
  const create = {
    ref: 'A',
    plan: 'Basic',
    appliance: 'Bedroom AC',
    starts: date(-340),
    ends: date(20),
    fee: 3400,
    visits: 2,
    nextVisit: date(2),
  };
  await request('/contracts', { ...create, nextVisit: '2026-02-30' }, 'POST', 400);
  const c = await request('/contracts', create);
  await request('/contracts', { ...create, ref: 'B', appliance: 'bedroom  ac' }, 'POST', 409);
  const patch = (action, version, extra = {}, expected = 200) =>
    request('/contracts/' + c.id, { action, version, ...extra }, 'PATCH', expected);
  assert.deepEqual(
    reminders.list(now).next.map(e => e.kind),
    ['AMC renewal', 'AMC service']
  );
  await reminders.tick(now);
  assert.equal(sent.length, 0);
  assert.equal(reminders.list(now).history.filter(h => h.channel === 'WhatsApp').length, 2);
  await request('/preferences/A', { enabled: true, changed: 0 }, 'PATCH');
  await request('/preferences/A', { enabled: false, changed: 0 }, 'PATCH', 409);
  await Promise.all([reminders.tick(now), reminders.tick(now)]);
  await reminders.tick(now + 1);
  assert.equal(sent.length, 2);
  await patch('reschedule', 0, { nextVisit: date(8) });
  await patch('cancel', 0, {}, 409);
  await patch('visit', 1, { serviced: today, notes: 'private visit', nextVisit: date(-1) }, 400);
  assert.equal((await request('')).visits.length, 0);
  await patch('visit', 1, { serviced: today, notes: 'private visit', nextVisit: date(6) });
  const done = await patch('visit', 2, { serviced: today, notes: 'checked fan' });
  assert.equal(done.nextVisit, '');
  await patch('visit', 3, { serviced: today, notes: 'Extra' }, 400);
  assert.equal((await request('')).visits.length, 2);
  fail = true;
  await reminders.tick(now + 13 * day);
  await reminders.tick(now + 13 * day + 60000);
  assert.equal(sent.length, 3);
  fail = false;
  await reminders.tick(now + 13 * day + 16 * 60000);
  assert.equal(sent.length, 4);
  assert.equal(sent[2].key, sent[3].key);
  const renewal = await patch('renew', 3, {
    ...create,
    starts: date(21),
    ends: date(385),
    nextVisit: date(80),
  });
  assert.ok(reminders.list(now).next.every(e => !e.key.includes(c.id)));
  await request('/contracts/' + renewal.id, { action: 'cancel', version: 0 }, 'PATCH');
  await patch('cancel', 5);
  const pref = (await request('')).preferences[0];
  await request('/preferences/A', { enabled: false, changed: pref.changed }, 'PATCH');
  await reminders.tick(now);
  assert.equal(sent.length, 4);
  db.prepare("UPDATE enquiries SET status='Scheduled',visitAt=? WHERE ref='B'").run(now + day);
  assert.deepEqual(
    reminders.list(now).next.map(e => e.kind),
    ['Appointment']
  );
  assert.equal(reminders.list(now + day).next.length, 0);
  db.prepare("UPDATE enquiries SET status='Completed',completedAt=? WHERE ref='B'").run(
    now - 2 * day
  );
  assert.deepEqual(
    reminders.list(now).next.map(e => e.kind),
    ['Service feedback', 'Service check-in']
  );
  assert.equal((await request('/test', { to: 'override@example.test' })).status, 'Accepted');
  await request('/test', {}, 'POST', 409);
  assert.equal(sent.length, 5);
  for (const { url, body, key } of sent) {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.deepEqual(body.to, [inbox]);
    assert.doesNotMatch(body.text, /private|customer@/);
    assert.ok(key);
  }
  process.env.STAGING_INBOX = 'changed@example.test';
  assert.equal(reminders.list().mode, 'Preview');
});
