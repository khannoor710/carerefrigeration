import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pages } from '../config/catalog.js';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import sharp from 'sharp';
test('every advertised service has a crawlable page, matching metadata and enquiry form', () => {
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  const home = readFileSync('dist/index.html', 'utf8');
  assert.equal(new Set(pages.map(s => s.slug)).size, 9);
  for (const { slug, name } of pages) {
    const page = readFileSync('dist/' + slug + '/index.html', 'utf8');
    const url = 'https://www.carerefrigeration.com/' + slug;
    assert.ok(home.includes('href="/' + slug + '"'));
    assert.ok(sitemap.includes('<loc>' + url + '</loc>'));
    assert.ok(page.includes('rel="canonical" href="' + url + '"'));
    assert.match(page, /<h1>/);
    assert.match(page, /id="booking"/);
    const data = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(data.url, url);
    assert.equal(data.provider.name, 'Care Refrigeration');
    assert.ok(page.includes(encodeURIComponent(name)));
  }
  assert.ok(!sitemap.includes('/admin'));
});
test('a visit preference, private image and acquisition source survive the booking workflow', async t => {
  process.env.ADMIN_PASSWORD = randomUUID();
  process.env.MAIL_DISABLED = '1';
  const { setup } = await import('../enquiries.js');
  const db = new DatabaseSync(':memory:');
  const app = express();
  app.use(express.json({ limit: '210kb' }));
  setup(app, db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  let cookie = '';
  const request = (path, data, method = data ? 'POST' : 'GET') =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      headers: {
        cookie,
        'content-type': 'application/json',
        'idempotency-key': 'example-request-000097',
      },
      method,
      body: JSON.stringify(data),
    });
  const details = {
    name: 'Example',
    phone: '9000000000',
    appliance: 'Air Conditioner Repair',
    issue: 'Noise',
    preferredDate: '2099-10-20',
    preferredTime: 'Morning',
    locality: 'Andheri West',
    channel: 'Google Maps',
  };
  const booking = 'ai/booking-confirmation';
  const post = extra => request(booking, { ...details, ...extra });
  assert.equal((await post({ preferredDate: '2020-01-01' })).status, 400);
  assert.equal((await post({ preferredDate: '2099-02-31' })).status, 400);
  assert.equal((await post({ photo: 'data:image/jpeg;base64,Zm9v' })).status, 400);
  const jpg = await sharp('public/technician.webp').resize(128).jpeg().toBuffer();
  const file = { photo: 'data:image/jpeg;base64,' + jpg.toString('base64') };
  const receipt = await post(file);
  assert.equal(receipt.status, 201);
  const { bookingRef } = await receipt.json();
  assert.equal((await post(file)).status, 200);
  const route = 'admin/enquiries/' + bookingRef;
  assert.equal((await request(route + '/photo')).status, 401);
  assert.equal((await request('admin/activity')).status, 401);
  const event = { channel: details.channel, page: 'home', event: 'call' };
  assert.equal((await request('activity', { ...event, page: details.phone })).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await request('activity', event)).status, 204);
  const login = await request('admin/login', {
    username: 'admin',
    password: process.env.ADMIN_PASSWORD,
  });
  cookie = login.headers.get('set-cookie').split(';')[0];
  const image = await request(route + '/photo');
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.match(image.headers.get('cache-control'), /no-store/);
  const rows = await (await request('admin/enquiries')).json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].locality, details.locality);
  assert.equal(rows[0].preferredTime, details.preferredTime);
  assert.equal(rows[0].channel, details.channel);
  assert.equal(rows[0].hasPhoto, 1);
  assert.ok(!('photo' in rows[0]));
  const save = amount =>
    request(route, { status: 'Completed', notes: '', version: 0, amount }, 'PATCH');
  assert.equal((await save(-5)).status, 400);
  assert.equal((await (await save(600)).json()).amount, 600);
  const report = await (await request('admin/activity')).json();
  assert.deepEqual(report, [{ ...event, total: 2 }]);
  db.exec("UPDATE enquiries SET created='2020-01-01'");
  assert.equal((await request(route + '/photo')).status, 404);
  await request('admin/activity');
  assert.equal(db.prepare('SELECT photo FROM enquiries').get().photo, null);
});
