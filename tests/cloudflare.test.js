import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import sharp from 'sharp';
import { book, mailReady } from '../worker/booking.js';
import { admin } from '../worker/admin.js';
import { tick } from '../worker/reminders.js';
import { commit, first } from '../worker/store.js';
import { todayIST, afterDays } from '../maintenance.js';

test('Cloudflare D1 preserves old rows, prevents conflicting visits and deduplicates staging mail', async t => {
  const mf = await getPlatformProxy({ persist: false, configPath: 'tests/d1.json' });
  t.after(() => mf.dispose());
  const db = mf.env.DB;
  async function migrate(file) {
    const sql = readFileSync('migrations/' + file + '.sql', 'utf8');
    await db.batch(
      sql
        .split(';')
        .filter(s => s.trim())
        .map(s => db.prepare(s))
    );
  }
  await migrate('0001_care');
  await db
    .prepare(
      "INSERT INTO enquiries(ref,requestKey,created,name,phone,email,appliance,issue) VALUES('old','old','2025-04-05','Test','9000000001','','AC','repair')"
    )
    .run();
  await migrate('0002_operations');
  const inbox = 'test@example.test';
  const env = {
    DB: db,
    APP_MODE: 'staging',
    STAGING_INBOX: inbox,
    BUSINESS_EMAIL: inbox,
    EMAIL_FROM: 'sender@example.test',
    MAIL_DISABLED: '0',
    RESEND_API_KEY: 'test',
  };
  assert.equal(mailReady({ ...env, APP_MODE: 'production' }), false);
  assert.equal(mailReady({ ...env, STAGING_INBOX: 'other@example.test' }), false);
  const deliveries = [];
  const tasks = [];
  const image = await sharp({ create: { width: 30, height: 20, channels: 3, background: 'red' } })
    .jpeg()
    .toBuffer();
  const body = {
    name: 'Sample',
    phone: '9000000000',
    email: 'customer@example.test',
    appliance: 'Air Conditioner Repair',
    issue: 'hot air',
    photo: 'data:image/jpeg;base64,' + image.toString('base64'),
    locality: 'Andheri',
    preferredTime: 'Morning',
  };
  const request = new Request('https://example.test/', {
    headers: { 'Idempotency-Key': crypto.randomUUID() },
  });
  // Intercept only the provider. Miniflare may use local HTTP for the D1 binding.
  const original = globalThis.fetch;
  const renewalAttempts = [];
  const redirectModes = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url) !== 'https://api.resend.com/emails') return original(url, options);
    redirectModes.push(options.redirect);
    const payload = JSON.parse(options.body);
    if (payload.subject.includes('AMC renewal')) {
      renewalAttempts.push({ key: options.headers['Idempotency-Key'], payload });
      if (renewalAttempts.length === 1) return new Response('', { status: 503 });
    }
    deliveries.push(payload);
    return Response.json({ id: crypto.randomUUID() });
  });
  const submit = () => book(request, body, env, { waitUntil: p => tasks.push(p) });
  const res = await submit();
  assert.equal(res.status, 201);
  const { bookingRef: ref } = await res.json();
  await Promise.all(tasks);
  assert.equal((await submit()).status, 200);
  assert.equal(deliveries.length, 2);
  const call = (path, method = 'GET', data = {}) =>
    admin(method, new URL('https://example.test/api/admin/' + path), data, env, {});
  const jobs = await (await call('enquiries')).json();
  assert.equal(jobs.length, 2);
  assert.equal(jobs.find(r => r.ref === ref).hasPhoto, 1);
  const photo = await call('enquiries/' + ref + '/photo');
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal((await sharp(await photo.arrayBuffer()).metadata()).width, 30);
  const tech = await (await call('technicians', 'POST', { name: 'Technician' })).json();
  const edit = {
    version: 0,
    technicianId: tech.id,
    visitAt: Math.floor(Date.now() / 60000 + 120) * 60000,
    status: 'Scheduled',
  };
  const conflicts = await Promise.all([ref, 'old'].map(k => call('enquiries/' + k, 'PATCH', edit)));
  assert.deepEqual(conflicts.map(r => r.status).sort(), [200, 409]);
  assert.equal((await first(db, 'SELECT COUNT(*) n FROM job_events')).n, 1);
  await assert.rejects(commit(db, 0, [['DELETE FROM technicians']]), e => e.status === 409);
  const today = todayIST();
  const create = {
    ref,
    starts: afterDays(today, -10),
    ends: afterDays(today, 20),
    nextVisit: afterDays(today, 10),
    plan: 'Basic',
    appliance: 'AC',
    fee: 1500,
    visits: 2,
  };
  const plans = await Promise.all([1, 2].map(() => call('maintenance/contracts', 'POST', create)));
  assert.deepEqual(plans.map(r => r.status).sort(), [200, 409]);
  const plan = await plans.find(r => r.ok).json();
  const pref = await call('maintenance/preferences/' + ref, 'PATCH', { enabled: true, changed: 0 });
  assert.equal(pref.status, 200);
  const now = Date.now();
  await Promise.all([tick(env, now), tick(env, now)]);
  await tick(env, now + 60000);
  assert.equal(renewalAttempts.length, 1);
  await Promise.all([tick(env, now + 300000), tick(env, now + 300000)]);
  assert.equal(renewalAttempts.length, 2);
  assert.deepEqual(renewalAttempts[0], renewalAttempts[1]);
  assert.ok(redirectModes.every(mode => mode === 'manual'));
  const state = await (await call('maintenance')).json();
  assert.ok(state.lastTick);
  assert.equal(
    state.history.filter(
      h => h.channel === 'WhatsApp' && h.kind === 'AMC renewal' && h.status === 'Preview'
    ).length,
    1
  );
  assert.equal(
    state.history.filter(
      h => h.channel === 'Email' && h.kind === 'AMC renewal' && h.status === 'Accepted'
    ).length,
    1
  );
  const after = deliveries.length;
  await tick(env);
  assert.equal(deliveries.length, after);
  assert.ok(after >= 3);
  for (const payload of deliveries) assert.equal([payload.to].flat().join(','), inbox);
  assert.equal(
    (await call('maintenance/contracts/' + plan.id, 'PATCH', { action: 'cancel', version: 0 }))
      .status,
    200
  );
  assert.equal(
    (await (await call('maintenance')).json()).next.some(r => r.kind.includes('AMC')),
    false
  );
});
