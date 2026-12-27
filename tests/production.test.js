import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { snapshot } from '../storage.js';

const env = {
  NODE_ENV: 'production',
  RAILWAY_ENVIRONMENT_ID: 'test',
  PORT: '0',
  ADMIN_PASSWORD: randomUUID(),
  MAIL_DISABLED: '1',
};
const script = resolve('server.js');
test('Railway startup rejects a missing mount, weak admin credentials or incomplete mail settings', () => {
  for (const [extra, reason] of [
    [{}, /Attach a Railway volume/],
    [{ RAILWAY_VOLUME_MOUNT_PATH: tmpdir(), ADMIN_PASSWORD: 'short' }, /ADMIN_PASSWORD/],
    [{ RAILWAY_VOLUME_MOUNT_PATH: tmpdir(), MAIL_DISABLED: '0' }, /BUSINESS_EMAIL/],
  ]) {
    const result = spawnSync(process.execPath, [script], {
      env: { ...env, ...extra },
      timeout: 8000,
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  }
});
test('seven daily snapshots retain restorable database contents', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'care-snapshot-'));
  const db = new DatabaseSync(join(dir, 'store.sqlite'));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec('CREATE TABLE demo (id INTEGER)');
  for (let i = 1; i <= 8; i++) {
    db.prepare('INSERT INTO demo VALUES (?)').run(i);
    await snapshot(db, dir, new Date(Date.UTC(2026, 0, i)));
  }
  const backups = join(dir, 'backups');
  assert.equal(readdirSync(backups).length, 7);
  const restored = new DatabaseSync(join(backups, 'care-2026-01-08.sqlite'), { readOnly: true });
  assert.equal(restored.prepare('SELECT count(*) as n FROM demo').get().n, 8);
  restored.close();
});
test(
  'production proxy, secure session, gallery, spam limits and volume persistence',
  { timeout: 45000 },
  async t => {
    const dir = mkdtempSync(join(tmpdir(), 'care-volume-'));
    let child,
      base,
      cookie = '';
    async function start() {
      if (!existsSync('dist/index.html')) {
        // A production server requires a build.
        throw Error('Run npm run build before the production test.');
      }
      child = spawn(process.execPath, [script], {
        cwd: dir,
        env: { ...env, RAILWAY_VOLUME_MOUNT_PATH: dir },
      });
      let errors = '';
      child.stderr.on('data', c => {
        errors += c;
      });
      for await (const chunk of child.stdout.iterator({ destroyOnReturn: false })) {
        const port = String(chunk).match(/localhost:(\d+)/)?.[1];
        if (port) {
          base = 'http://127.0.0.1:' + port;
          return;
        }
      }
      throw Error(errors);
    }
    async function stop() {
      if (child && child.exitCode === null && child.signalCode === null) {
        child.kill();
        await once(child, 'exit');
      }
    }
    t.after(async () => {
      await stop();
      rmSync(dir, { recursive: true, force: true });
    });
    await start();
    const request = (path, opts = {}) =>
      fetch(base + path, {
        ...opts,
        headers: { cookie, 'X-Forwarded-Proto': 'https', ...opts.headers },
      });
    const post = (path, data, headers = {}) =>
      request(path, {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json', ...headers },
      });
    const login = () =>
      post('/api/admin/login', { username: 'admin', password: env.ADMIN_PASSWORD });
    async function signIn() {
      const result = await login();
      assert.equal(result.status, 200);
      const value = result.headers.get('set-cookie');
      for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(value.includes(flag));
      cookie = value.split(';')[0];
    }
    for (const path of ['/', '/admin', '/healthz']) assert.equal((await request(path)).status, 200);
    for (const path of ['/enquiries.sqlite', '/data/enquiries.sqlite', '/.env.local'])
      assert.equal((await request(path)).status, 404);
    assert.equal(
      (
        await post(
          '/api/admin/login',
          { username: 'admin', password: env.ADMIN_PASSWORD },
          { 'X-Forwarded-Proto': 'http' }
        )
      ).status,
      400
    );
    await signIn();
    const getGallery = async () => (await (await request('/api/gallery')).json()).images;
    const defaults = await getGallery();
    assert.equal(defaults.length, 6);
    let size = 0;
    for (const image of defaults) {
      const res = await request(image.src);
      assert.equal(res.headers.get('content-type'), 'image/webp');
      size += (await res.arrayBuffer()).byteLength;
    }
    assert.ok(size < 1500000);
    t.diagnostic('Gallery bytes: ' + size);
    const upload = bytes => {
      const body = new FormData();
      body.append('image', new Blob([bytes], { type: 'image/webp' }), 'test.webp');
      body.append('title', 'Example');
      body.append('alt', 'Demo');
      return request('/api/gallery/upload', {
        method: 'POST',
        headers: { 'X-Care-Admin': '1' },
        body,
      });
    };
    assert.equal((await upload('invalid image')).status, 400);
    assert.equal((await upload(readFileSync('public/technician.webp'))).status, 201);
    const saved = (await getGallery())[0];
    const book = data =>
      post('/api/ai/booking-confirmation', {
        appliance: 'Refrigerator Repair',
        issue: 'Test',
        name: 'Test',
        phone: '9000000000',
        ...data,
      });
    assert.equal((await book({ website: 'autofilled' })).status, 400);
    const preview = await book({ email: 'visitor@example.test' });
    assert.equal(preview.status, 201);
    const receipt = await preview.json();
    assert.match(receipt.confirmation, /no email was sent/i);
    assert.doesNotMatch(receipt.confirmation, /aim to call/i);
    assert.equal((await (await request('/api/booking-options')).json()).emailEnabled, false);
    for (let i = 1; i < 3; i++) assert.equal((await book({ issue: 'Example ' + i })).status, 201);
    assert.equal((await book({ phone: '+91 90000 00000' })).status, 429);
    await stop();
    await start();
    assert.equal((await request('/api/admin/session')).status, 401);
    await signIn();
    assert.equal((await getGallery())[0].id, saved.id);
    const rows = await (await request('/api/admin/enquiries')).json();
    assert.equal(rows.length, 3);
    assert.equal(rows[0].businessMail, 'Disabled');
    assert.equal(rows.find(row => row.ref === receipt.bookingRef).customerMail, 'Disabled');
    const remove = id =>
      request('/api/gallery/' + id, { method: 'DELETE', headers: { 'X-Care-Admin': '1' } });
    assert.equal((await remove(defaults[0].id)).status, 200);
    assert.equal((await remove(saved.id)).status, 200);
    assert.equal((await request(saved.src)).status, 404);
    await post('/api/gallery/reset', {});
    assert.deepEqual(await getGallery(), defaults);
  }
);
