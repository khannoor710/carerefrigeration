// Run only on a verified Workers Free account. No DNS or Railway operations here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { parse } from 'dotenv';
import { mailReady } from '../worker/booking.js';

const [, , mode, flag] = process.argv;
const dry = flag === '--dry-run';
if (!['staging', 'production'].includes(mode) || (flag && !dry))
  throw Error('Use staging or production, optionally with --dry-run.');
const staging = mode === 'staging';
const name = staging ? 'care-refrigeration-staging' : 'care-refrigeration';
const vars = { APP_MODE: mode, MAIL_DISABLED: staging ? '1' : '0' };
const allowed = [
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  ...(staging ? ['STAGING_PASSWORD'] : ['EMAIL_FROM', 'BUSINESS_EMAIL', 'RESEND_API_KEY']),
];
const input = dry
  ? {
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: randomUUID(),
      STAGING_PASSWORD: randomUUID(),
      EMAIL_FROM: 'test@example.test',
      BUSINESS_EMAIL: 'demo@example.test',
      RESEND_API_KEY: 'dry-run',
    }
  : parse(readFileSync('.dev.vars.' + mode));
const secrets = Object.fromEntries(allowed.map(key => [key, input[key]]));
if (
  !secrets.ADMIN_USERNAME?.trim() ||
  !(secrets.ADMIN_PASSWORD?.trim().length >= 16) ||
  /^your_secure_password|^local-preview-only/.test(secrets.ADMIN_PASSWORD)
)
  throw Error('Set a username and a unique admin password of 16 or more characters.');
if (staging) {
  if (
    !/^[!-~]{20,}$/.test(secrets.STAGING_PASSWORD || '') ||
    secrets.STAGING_PASSWORD === secrets.ADMIN_PASSWORD
  )
    throw Error('Set a separate printable staging password of at least 20 characters.');
} else if (!mailReady({ ...vars, ...secrets }))
  throw Error('Check Resend credentials, business inbox and verified sender.');

function wrangler(args, capture = false) {
  return execFileSync(resolve('node_modules/.bin/wrangler'), args, {
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  });
}
function database() {
  if (dry) return '00000000-0000-0000-0000-000000000000';
  const find = () =>
    JSON.parse(wrangler(['d1', 'list', '--json'], true)).find(db => db.name === name);
  let db = find();
  if (!db) {
    wrangler(['d1', 'create', name, '--location', 'apac', '--update-config=false']);
    db = find();
  }
  if (!db?.uuid) throw Error('Cannot identify the D1 database. Aborting release.');
  return db.uuid;
}

const config = JSON.parse(readFileSync('wrangler.json', 'utf8'));
delete config.$schema;
config.name = name;
config.vars = vars;
config.main = '../worker/index.js';
config.assets.directory = '../.worker-dist';
if (staging) config.assets.run_worker_first = true;
else
  config.routes = [
    { pattern: 'www.carerefrigeration.com', custom_domain: true, zone_name: 'carerefrigeration.com' },
  ];
config.d1_databases = [
  { binding: 'DB', database_name: name, database_id: database(), migrations_dir: '../migrations' },
];
mkdirSync('.wrangler', { recursive: true });
const file = '.wrangler/' + mode + (dry ? '.dry.json' : '.json');
writeFileSync(file, JSON.stringify(config, null, 2));
if (!dry) wrangler(['d1', 'migrations', 'apply', 'DB', '--remote', '--config', file]);
const dir = mkdtempSync(join(tmpdir(), 'care-release-'));
try {
  const path = join(dir, 'secrets.json');
  writeFileSync(path, JSON.stringify(secrets), { mode: 0o600 });
  wrangler(['deploy', '--config', file, '--secrets-file', path, ...(dry ? ['--dry-run'] : [])]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
