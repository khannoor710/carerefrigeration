import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import express from 'express';

test('public staging protects admin and restricts both notifications to one inbox', async t => {
  delete process.env.STAGING_PASSWORD;
  const inbox = 'approved@example.test';
  Object.assign(process.env, {
    NODE_ENV: 'production',
    APP_MODE: 'staging',
    STAGING_PUBLIC: '1',
    ADMIN_PASSWORD: randomUUID(),
    TRUST_PROXY: '1',
    STAGING_INBOX: inbox,
    BUSINESS_EMAIL: inbox,
    MAIL_DISABLED: '0',
    RESEND_API_KEY: 're_test_only',
    EMAIL_FROM: 'Care <sender@example.test>',
  });
  const { validateConfig } = await import('../loadEnv.js');
  validateConfig();
  process.env.BUSINESS_EMAIL = 'other@example.test';
  assert.throws(validateConfig, /approved staging inbox/);
  process.env.BUSINESS_EMAIL = inbox;
  const deliveries = [];
  const localFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    deliveries.push(JSON.parse(options.body));
    return Response.json({ id: 'mocked' });
  });
  const { setup } = await import('../enquiries.js');
  const db = new DatabaseSync(':memory:');
  const app = express();
  app.use(express.json());
  setup(app, db);
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { 'X-Forwarded-Proto': 'https', 'Content-Type': 'application/json' };
  assert.equal((await localFetch(base + '/healthz')).status, 200);
  const options = await localFetch(base + '/api/booking-options', { headers });
  assert.equal(options.status, 200);
  assert.equal(options.headers.get('www-authenticate'), null);
  assert.match(options.headers.get('x-robots-tag'), /noindex/);
  assert.equal((await localFetch(base + '/api/booking-options')).status, 403);
  for (const path of ['/api/admin/enquiries', '/api/admin/session']) {
    const response = await localFetch(base + path, { headers });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), null);
  }
  const login = await localFetch(base + '/api/admin/login', {
    method: 'POST',
    headers,
    body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const inboxResponse = await localFetch(base + '/api/admin/enquiries', {
    headers: { ...headers, cookie },
  });
  assert.equal(inboxResponse.status, 200);
  const api = base + '/api/ai/booking-confirmation';
  const params = {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Test',
      email: 'different@example.test',
      phone: '9000000000',
      appliance: 'Refrigerator Repair',
      issue: 'Test request',
    }),
  };
  const result = await localFetch(api, params);
  assert.equal(result.status, 201);
  const receipt = await result.json();
  assert.match(receipt.confirmation, /No visit/);
  assert.equal(deliveries.length, 2);
  for (const m of deliveries) {
    assert.equal([m.to].flat().join(','), inbox);
    assert.ok(m.subject.startsWith('[STAGING TEST]'));
    assert.ok(m.subject.includes(receipt.bookingRef));
    assert.ok(!m.html.includes('different@example.test'));
    assert.ok(!m.html.includes('Response Required'));
  }
});
