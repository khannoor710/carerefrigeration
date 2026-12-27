import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

test('booking persistence, access controls and admin workflow', { timeout: 30000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'care-test-'));
  const password = randomUUID();
  let server, base;
  async function start() {
    server = spawn(process.execPath, [resolve('server.js')], {
      cwd: dir,
      env: { DATA_DIR: dir, PORT: '0', ADMIN_PASSWORD: password },
    });
    for await (const chunk of server.stdout.iterator({ destroyOnReturn: false })) {
      const match = chunk.toString().match(/localhost:(\d+)/);
      if (match) {
        base = 'http://127.0.0.1:' + match[1];
        break;
      }
    }
  }
  async function stop() {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  }
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  });
  await start();
  let cookie = '';
  const call = async (path, method = 'GET', body) =>
    fetch(base + '/api/' + path, {
      method,
      headers: {
        cookie,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'test-request-0000001',
      },
      body: JSON.stringify(body),
    });
  const inbox = 'admin/enquiries';
  for (const [route, method] of [
    [inbox, 'GET'],
    [inbox + '/CR-test', 'PATCH'],
    ['gallery/upload', 'POST'],
    ['gallery/reset', 'POST'],
    ['gallery/0', 'DELETE'],
  ])
    assert.equal((await call(route, method, method === 'GET' ? undefined : {})).status, 401);
  const book = data => call('ai/booking-confirmation', 'POST', data);
  const input = { name: 'Test', appliance: 'Air Conditioner Repair', issue: 'Not cooling' };
  assert.equal((await book(input)).status, 400);
  input.phone = '9000000000';
  const first = await book(input);
  assert.equal(first.status, 201);
  const { bookingRef } = await first.json();
  assert.equal((await (await book(input)).json()).bookingRef, bookingRef);
  const login = p => call('admin/login', 'POST', { username: 'admin', password: p });
  assert.equal((await login('incorrect')).status, 401);
  async function signIn() {
    const result = await login(password);
    assert.equal(result.status, 200);
    cookie = result.headers.get('set-cookie').split(';')[0];
  }
  await signIn();
  const list = async () => (await call(inbox)).json();
  const rows = await list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].businessMail, 'Disabled');
  const tech = await (await call('admin/technicians', 'POST', { name: 'Demo Technician' })).json();
  const edit = () =>
    call(inbox + '/' + bookingRef, 'PATCH', {
      status: 'Scheduled',
      technicianId: tech.id,
      visitAt: Date.UTC(2090, 0, 1),
      notes: 'Tuesday',
      version: 0,
    });
  assert.equal((await edit()).status, 200);
  assert.equal((await edit()).status, 409);
  await stop();
  await start();
  assert.equal((await call(inbox)).status, 401);
  await signIn();
  const [persisted] = await list();
  assert.equal(persisted.notes, 'Tuesday');
  assert.equal(persisted.technicianId, tech.id);
  assert.equal(persisted.visitAt, Date.UTC(2090, 0, 1));
  assert.equal((await (await call(inbox + '/' + bookingRef + '/history')).json()).events.length, 1);
  assert.equal((await (await call('admin/technicians')).json())[0].name, 'Demo Technician');
  await call('admin/logout', 'POST', {});
  assert.equal((await call(inbox)).status, 401);
});
