import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { minute, istInput, fromIst } from '../dispatch.js';

test('Mumbai scheduling times are independent of the staff device time zone', () => {
  assert.equal(fromIst('2030-01-01T00:15'), Date.UTC(2029, 11, 31, 18, 45));
  assert.equal(istInput(Date.UTC(2029, 11, 31, 18, 45)), '2030-01-01T00:15');
});
test('admin visits, availability, follow-ups and history share a consistent timeline', async t => {
  process.env.ADMIN_PASSWORD = randomUUID();
  process.env.MAIL_DISABLED = '1';
  const db = new DatabaseSync(':memory:');
  const { setup } = await import('../enquiries.js');
  const app = express();
  app.use(express.json());
  setup(app, db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  let cookie = '';
  const request = async (path, body, method = body ? 'POST' : 'GET', expected = 200) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, expected, method + ' ' + path + ' ' + res.status);
    if (path === 'admin/login') cookie = res.headers.get('set-cookie').split(';')[0];
    return res.headers.get('content-type')?.includes('json') ? res.json() : null;
  };
  const create = async (issue, phone) =>
    (
      await request(
        'ai/booking-confirmation',
        {
          name: 'Example',
          appliance: 'Refrigerator Repair',
          issue,
          phone,
          technicianId: 42,
          notes: 'ignored',
          followUpAt: 1,
        },
        'POST',
        201
      )
    ).bookingRef;
  const a = await create('Door fault', '9000000000');
  const b = await create('Ice build-up', '+91 90000 00000');
  const c = await create('Noise', '9000000001');
  const team = 'admin/technicians';
  const inbox = 'admin/enquiries/';
  const history = inbox + a + '/history';
  const edit = (ref, version, changes, code = 200) =>
    request(inbox + ref, { version, ...changes }, 'PATCH', code);
  await request(team, undefined, 'GET', 401);
  await request(team, { name: 'Demo' }, 'POST', 401);
  await request(history, undefined, 'GET', 401);
  await edit(a, 0, { technicianId: 1 }, 401);
  await request('admin/login', { username: 'admin', password: process.env.ADMIN_PASSWORD });
  const initial = (await request('admin/enquiries')).find(e => e.ref === a);
  assert.equal(initial.technicianId, null);
  assert.equal(initial.notes, '');
  assert.equal(initial.followUpAt, null);
  const { id } = await request(team, { name: 'Demo One' });
  const other = await request(team, { name: 'Demo Two' });
  await request(team, { name: '  demo   one  ' }, 'POST', 409);
  const visitAt = fromIst('2090-04-05T12:30');
  const slot = { status: 'Scheduled', technicianId: id, visitAt, duration: 90 };
  await edit(a, 0, { ...slot, technicianId: 7777 }, 400);
  await edit(a, 0, { ...slot, duration: -10 }, 400);
  await edit(a, 0, { ...slot, visitAt: fromIst('2020-01-01T13:00') }, 400);
  await edit(a, 0, { status: 'Scheduled' }, 400);
  await edit(a, 0, { followUpAt: 1 }, 400);
  await edit(a, 0, { ...slot, followUpAt: visitAt - minute, followUpNote: 'Call before leaving' });
  await edit(a, 0, { followUpAt: null }, 409);
  await request(team + '/' + id, { active: false }, 'PATCH', 409);
  await edit(b, 0, { ...slot, visitAt: visitAt - 30 * minute }, 409);
  await edit(b, 0, { ...slot, visitAt: visitAt + 60 * minute }, 409);
  await edit(b, 0, { ...slot, visitAt: visitAt + 90 * minute });
  await edit(c, 0, { ...slot, technicianId: other.id });
  await edit(c, 1, { technicianId: id }, 409);
  await edit(a, 1, { followUpAt: visitAt + minute });
  const closed = await edit(a, 2, { followUpAt: null });
  assert.equal(closed.followUpNote, '');
  const cancelled = await edit(a, 3, { status: 'Cancelled' });
  assert.equal(cancelled.visitAt, visitAt);
  await edit(c, 1, { technicianId: id });
  await edit(c, 2, { status: 'Contacted' });
  const finished = await edit(b, 1, { status: 'Completed', amount: 500, notes: 'New seal' });
  assert.ok(finished.completedAt);
  const archive = await request(team + '/' + other.id, { active: false }, 'PATCH');
  assert.equal(archive.active, 0);
  await edit(c, 3, { technicianId: other.id }, 400);
  await request(team + '/' + other.id, { active: true }, 'PATCH');
  const log = await request(history);
  assert.deepEqual(log.refs.sort(), [a, b].sort());
  assert.ok(log.events.every(e => e.ref !== c));
  assert.match(JSON.stringify(log.events), /New seal/);
  assert.match(JSON.stringify(log.events), /Follow-up closed/);
  assert.equal(log.events.filter(e => e.ref === b).length, 2);
  await request('admin/logout', {}, 'POST', 204);
  await request(history, undefined, 'GET', 401);
});
