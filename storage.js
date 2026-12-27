import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { directory } from './loadEnv.js';

export function openStore() {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'enquiries.sqlite'));
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  return db;
}

// Online snapshots include gallery images as well as enquiries. Never serve this directory.
export async function snapshot(db, root = directory, date = new Date()) {
  const folder = join(root, 'backups');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const name = 'care-' + date.toISOString().slice(0, 10) + '.sqlite';
  const target = join(folder, name);
  if (existsSync(target)) return;
  const temp = target + '.partial';
  rmSync(temp, { force: true });
  await backup(db, temp);
  renameSync(temp, target);
  const files = readdirSync(folder)
    .filter(f => /^care-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
    .sort();
  for (const old of files.slice(0, -7)) rmSync(join(folder, old));
}
export function scheduleSnapshots(db) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      await snapshot(db);
    } catch (error) {
      console.error('Daily SQLite backup failed', error.code);
    } finally {
      running = false;
    }
  }
  void run();
  setInterval(run, 3600000).unref();
}
