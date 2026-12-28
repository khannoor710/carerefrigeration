import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Miniflare, FormData, Response, convertV4MiniflareOptions } from 'miniflare';
import { buildSync } from 'esbuild';

const script = buildSync({
  entryPoints: ['worker/index.js'],
  format: 'esm',
  bundle: true,
  write: false,
}).outputFiles[0].text;
const booking = {
  name: 'Visitor <demo>',
  phone: '9000000000',
  issue: 'Leak <test>',
  appliance: 'Air Conditioner Repair',
  email: 'visitor@example.test',
};
const route = '/api/ai/booking-confirmation',
  inbox = '/api/admin/enquiries';
async function fixture(t, extra = {}, responseStatus = 200) {
  const password = randomUUID(),
    sent = [];
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script,
      compatibilityDate: '2026-10-01',
      d1Databases: ['DB'],
      bindings: { APP_MODE: 'staging', MAIL_DISABLED: '1', ADMIN_PASSWORD: password, ...extra },
      outboundService: async req => {
        sent.push({
          url: req.url,
          body: await req.json(),
          key: req.headers.get('Idempotency-Key'),
        });
        return Response.json({ id: 'synthetic' }, { status: responseStatus });
      },
    })
  );

  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  const statements = (
    readFileSync('migrations/0001_care.sql', 'utf8') +
    '\n' +
    readFileSync('migrations/0002_operations.sql', 'utf8')
  )
    .split(';')
    .filter(s => s.trim());
  await db.batch(statements.map(s => db.prepare(s)));
  let cookie = '';
  function call(path, method = 'GET', data, headers = {}) {
    const form = data instanceof FormData;
    return mf.dispatchFetch('https://care.example.test' + path, {
      method,
      headers: {
        cookie,
        ...(form ? { 'X-Care-Admin': '1' } : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: form ? data : JSON.stringify(data),
    });
  }
  const post = (path, data, headers) => call(path, 'POST', data, headers);
  async function login() {
    const res = await post('/api/admin/login', { username: 'admin', password });
    assert.equal(res.status, 200);
    const value = res.headers.get('Set-Cookie');
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=28800'])
      assert.ok(value.includes(flag));
    cookie = value.split(';')[0];
  }
  async function saved(ref) {
    for (let i = 0; i < 100; i++) {
      const row = await db.prepare('SELECT * FROM enquiries WHERE ref=?').bind(ref).first();
      if (row && row.businessMail !== 'Pending' && row.customerMail !== 'Pending') return row;
      await delay(20);
    }
    assert.fail('Notification status did not settle');
  }
  return { db, call, post, login, sent, saved };
}

test('Worker stores one callback, protects admin edits and rejects spam', async t => {
  const { call, post, login, sent } = await fixture(t);
  assert.equal((await call('/healthz')).status, 200);
  assert.equal((await call(inbox)).status, 401);
  assert.equal((await post('/api/gallery/reset', {})).status, 401);
  assert.equal(
    (await post('/api/admin/login', { username: 'admin', password: 'wrong' })).status,
    401
  );
  assert.equal((await post(route, booking, { Origin: 'https://bad.example.test' })).status, 403);
  for (const invalid of [
    { phone: '1' },
    { website: 'spam' },
    { appliance: 'unknown' },
    { email: 'one@test.net,two@test.net' },
  ])
    assert.equal((await post(route, { ...booking, ...invalid })).status, 400);
  const headers = { 'Idempotency-Key': randomUUID() };
  const requests = await Promise.all([
    post(route, booking, headers),
    post(route, booking, headers),
  ]);
  assert.deepEqual(requests.map(r => r.status).sort(), [200, 201]);
  const [a, b] = await Promise.all(requests.map(r => r.json()));
  assert.equal(a.bookingRef, b.bookingRef);
  assert.match(a.confirmation, /No email/);
  await login();
  const records = await (await call(inbox)).json();
  assert.equal(records.length, 1);
  assert.equal(records[0].phone, '+919000000000');
  assert.equal(records[0].businessMail, 'Disabled');
  assert.equal(records[0].requestKey, undefined);
  const edit = { status: 'Contacted', notes: 'test', version: 0 };
  const patch = () => call(inbox + '/' + a.bookingRef, 'PATCH', edit);
  assert.equal((await (await patch()).json()).version, 1);
  assert.equal((await patch()).status, 409);
  assert.equal((await post('/api/admin/logout', {})).status, 204);
  assert.equal((await call('/api/admin/session')).status, 401);
  for (const status of [201, 201, 429]) assert.equal((await post(route, booking)).status, status);
  assert.equal(sent.length, 0);
});

test('Worker gallery management, authorized uploads, removals and reset', async t => {
  const { call, post, login } = await fixture(t);
  const images = async () => (await (await call('/api/gallery')).json()).images;
  const initial = await images();
  assert.equal(initial.length, 6);
  await login();
  const upload = bytes => {
    const data = new FormData();
    data.append('image', new Blob([bytes], { type: 'image/webp' }), 'demo.webp');
    data.append('title', 'Demo');
    data.append('alt', 'Demo photo');
    return post('/api/gallery/upload', data);
  };
  assert.equal((await upload('invalid')).status, 400);
  const photo = readFileSync('public/technician.webp');
  const result = await upload(photo);
  assert.equal(result.status, 201, await result.text());
  const added = (await images())[0];
  assert.equal((await (await call('/api/gallery?latest=6')).json()).images.length, 6);
  assert.deepEqual(Buffer.from(await (await call(added.src)).arrayBuffer()), photo);
  for (const image of [added, initial[0]])
    assert.equal((await call('/api/gallery/' + image.id, 'DELETE')).status, 200);
  assert.equal((await call(added.src)).status, 404);
  assert.equal((await images()).length, 5);
  await post('/api/gallery/reset', {});
  assert.deepEqual(await images(), initial);
});

const mail = {
  APP_MODE: 'production',
  MAIL_DISABLED: '0',
  BUSINESS_EMAIL: 'care@example.test',
  EMAIL_FROM: 'Care <sender@example.test>',
  RESEND_API_KEY: 'mock',
};
test('Production uses mocked Resend, escapes form fields and respects the free email cap', async t => {
  const { post, db, sent, saved, call } = await fixture(t, mail);
  assert.equal((await call('/healthz')).status, 200);
  const headers = { 'Idempotency-Key': randomUUID() };
  const receipt = await (await post(route, booking, headers)).json();
  assert.equal((await saved(receipt.bookingRef)).customerMail, 'Sent');
  assert.equal((await post(route, booking, headers)).status, 200);
  assert.deepEqual(
    sent.map(m => m.body.to),
    [mail.BUSINESS_EMAIL, booking.email]
  );
  for (const m of sent) {
    assert.equal(m.url, 'https://api.resend.com/emails');
    assert.ok(m.key.startsWith(receipt.bookingRef));
    assert.match(m.body.html, /Leak &lt;test&gt;/);
  }
  await db.prepare('UPDATE mail_usage SET sent=89').run();
  const last = await saved((await (await post(route, booking)).json()).bookingRef);
  assert.equal(last.businessMail, 'Sent');
  assert.equal(last.customerMail, 'Quota reached');
  const capped = await saved((await (await post(route, booking)).json()).bookingRef);
  assert.equal(capped.businessMail, 'Quota reached');
  assert.equal(sent.length, 3);
});

test('Public staging routes both messages only to its test inbox', async t => {
  const { call, post, saved, sent } = await fixture(t, {
    ...mail,
    APP_MODE: 'staging',
    STAGING_INBOX: mail.BUSINESS_EMAIL,
  });
  assert.equal((await call(inbox)).status, 401);
  const res = await post(route, booking);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  await saved((await res.json()).bookingRef);
  assert.deepEqual(
    sent.map(m => m.body.to),
    [mail.BUSINESS_EMAIL, mail.BUSINESS_EMAIL]
  );
  assert.ok(sent.every(m => m.body.subject.startsWith('[STAGING TEST]')));
});

test('Resend failure preserves the enquiry and optional email is skipped', async t => {
  const { post, saved, sent } = await fixture(t, mail, 500);
  const { bookingRef } = await (await post(route, { ...booking, email: '' })).json();
  const row = await saved(bookingRef);
  assert.equal(row.businessMail, 'Failed');
  assert.equal(row.customerMail, 'Not requested');
  assert.equal(sent.length, 1);
});

test('Admin pages have stable cursors, session expiry and login throttling', async t => {
  const { db, call, login, post } = await fixture(t);
  await login();
  await db
    .prepare(
      `WITH RECURSIVE counter(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM counter WHERE i<105)
    INSERT INTO enquiries(ref,requestKey,created,name,phone,email,appliance,issue)
    SELECT 'CR-'||i,'key-'||i,'2026-01-01','Test','test','','test','test' FROM counter`
    )
    .run();
  const page = await call(inbox);
  const rows = await page.json();
  assert.equal(rows.length, 100);
  const cursor = page.headers.get('X-Next-Page');
  const next = await call(inbox + '?before=' + cursor);
  const rest = await next.json();
  assert.equal(rest.length, 5);
  assert.equal(new Set([...rows, ...rest].map(r => r.ref)).size, 105);
  assert.equal(next.headers.has('X-Next-Page'), false);
  await db.prepare('UPDATE sessions SET expires=0').run();
  assert.equal((await call(inbox)).status, 401);
  for (let i = 0; i < 10; i++) {
    const result = await post('/api/admin/login', { username: 'admin', password: 'wrong' });
    assert.equal(result.status, i === 9 ? 429 : 401);
  }
});

test('Production health check fails for missing Resend credentials', async t => {
  const { call } = await fixture(t, { ...mail, RESEND_API_KEY: '' });
  assert.equal((await call('/healthz')).status, 503);
});

test('Production preserves booking recipients and blocks staging-only outbound reminders', async t => {
  const { post, login, call, sent, saved } = await fixture(t, mail);
  await login();
  const result = await (
    await post(route, { ...booking, locality: 'Andheri West', preferredTime: 'Morning' })
  ).json();
  await saved(result.bookingRef);
  assert.deepEqual(
    sent.map(m => m.body.to),
    [mail.BUSINESS_EMAIL, booking.email]
  );
  assert.ok(sent.every(m => !m.body.subject.includes('[STAGING TEST]')));
  assert.deepEqual(await (await call('/api/booking-options')).json(), {
    staging: false,
    emailEnabled: true,
  });
  assert.equal((await post('/api/admin/maintenance/test', {})).status, 409);
  assert.equal((await (await call('/api/admin/maintenance')).json()).mode, 'Preview');
  assert.equal(sent.length, 2);
});

test('Production fails closed when a staging inbox leaks into configuration', async t => {
  const { call, post, sent, saved } = await fixture(t, {
    ...mail,
    STAGING_INBOX: mail.BUSINESS_EMAIL,
  });
  assert.equal((await call('/healthz')).status, 503);
  const receipt = await (await post(route, booking)).json();
  assert.equal((await saved(receipt.bookingRef)).businessMail, 'Not configured');
  assert.equal(sent.length, 0);
});
