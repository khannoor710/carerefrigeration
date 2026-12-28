import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { forward } from '../scripts/railway-staging/forward.js';

test('Old staging bookmarks move safely without forwarding cookies, query strings or writes', async t => {
  const server = createServer(forward).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const request = (path, method = 'GET') =>
    fetch('http://127.0.0.1:' + server.address().port + path, { redirect: 'manual', method });
  const target = 'https://care-refrigeration-staging.khannoor710.workers.dev';
  for (const path of ['/', '/admin', '/ac-repair-mumbai']) {
    const r = await request(path + '?token=private');
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), target + path);
  }
  assert.equal((await request('//other.test')).headers.get('location'), target + '/');
  assert.equal((await request('/healthz')).status, 200);
  for (const r of [
    await request('/api/admin/enquiries'),
    await request('/api/ai/booking-confirmation', 'POST'),
    await request('/', 'POST'),
  ]) {
    assert.equal(r.status, 410);
    assert.equal(r.headers.get('location'), null);
  }
});
