// Offline conversion only. Run on a private snapshot, never on the live volume.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolve, relative } from 'node:path';
const [, , input, backup, output] = process.argv;
if (
  !output ||
  [input, backup, output].some(p => !relative(process.cwd(), resolve(p)).startsWith('../'))
)
  throw Error(
    'Supply private paths outside the checkout for Railway SQLite, pre-migration D1 export and new SQL file.'
  );
const source = new DatabaseSync(input, { readOnly: true });
assert.equal(source.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
const check = new DatabaseSync(':memory:');
check.exec(readFileSync(backup, 'utf8'));
check.exec(readFileSync('migrations/0002_operations.sql', 'utf8'));
const jobs = check.prepare('SELECT COUNT(*) n FROM enquiries').get().n;
const count = table => source.prepare('SELECT COUNT(*) n FROM ' + table).get().n;
const defaults = JSON.parse(readFileSync('public/gallery-data.json')).images;
const gallery = source.prepare('SELECT id,visible,original FROM gallery').all();
assert.equal(gallery.length, defaults.length);
for (const image of defaults) {
  const id =
    'original-' +
    image.src
      .split('/')
      .pop()
      .replace(/[^a-zA-Z0-9_-]/g, '-');
  assert.ok(
    gallery.some(item => item.id === id && item.visible && item.original),
    'Review gallery differences before import.'
  );
}
assert.ok(
  !source.prepare('SELECT 1 FROM contact_preferences WHERE enabled=1').get(),
  'Pause outbound reminders before transfer.'
);
assert.ok(
  !source.prepare("SELECT 1 FROM reminder_log WHERE status IN ('Retry','Sending')").get(),
  'Resolve pending reminders before transfer.'
);
const literal = value => {
  if (value === null) return 'NULL';
  if (Number.isSafeInteger(value)) return String(value);
  if (value instanceof Uint8Array) return "X'" + Buffer.from(value).toString('hex') + "'";
  assert.equal(typeof value, 'string');
  return "CAST(X'" + Buffer.from(value).toString('hex') + "' AS TEXT)";
};
const queries = [];
for (const table of [
  'technicians',
  'enquiries',
  'job_events',
  'contracts',
  'contract_visits',
  'contact_preferences',
  'reminder_log',
  'activity',
]) {
  const fields = check
    .prepare('PRAGMA table_info(' + table + ')')
    .all()
    .map(c => c.name);
  const records = source
    .prepare('SELECT ' + fields.join(',') + ' FROM ' + table + ' ORDER BY rowid')
    .all();
  for (const row of records) {
    const values = fields.map(k => literal(k === 'renewedBy' ? null : row[k]));
    const sql =
      'INSERT INTO ' + table + '(' + fields.join(',') + ') VALUES(' + values.join(',') + ');';
    assert.ok(sql.length < 100000, 'Large attachment needs separate import');
    queries.push(sql);
  }
  console.log(table, records.length);
}
for (const { id, renewedBy } of source
  .prepare('SELECT id,renewedBy FROM contracts WHERE renewedBy IS NOT NULL')
  .all()) {
  queries.push(
    'UPDATE contracts SET renewedBy=' + literal(renewedBy) + ' WHERE id=' + literal(id) + ';'
  );
}
const sql = queries.join('\n');
check.exec(sql);
assert.equal(check.prepare('SELECT COUNT(*) n FROM enquiries').get().n, jobs + count('enquiries'));
assert.equal(check.prepare('PRAGMA foreign_key_check').all().length, 0);
assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
writeFileSync(output, sql, { flag: 'wx', mode: 0o600 });
