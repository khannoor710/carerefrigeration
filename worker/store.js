export const statement = (db, sql, ...args) =>
  args.length ? db.prepare(sql).bind(...args) : db.prepare(sql);
export const first = (db, ...args) => statement(db, ...args).first();
export const all = async (db, ...args) => (await statement(db, ...args).all()).results;
export const revision = db =>
  db.prepare('SELECT revision FROM admin_state WHERE id=1').first('revision');

// D1 batches roll back on any failing statement. A stale read causes a named
// CHECK failure before any write, including when two different jobs compete
// for one technician or two plans cover the same appliance.
export async function commit(db, version, queries) {
  const writes = [
    statement(
      db,
      'UPDATE admin_state SET revision=CASE WHEN revision=? THEN revision+1 ELSE -1 END WHERE id=1',
      version
    ),
    ...queries.map(q => statement(db, ...q)),
  ];
  try {
    const result = await db.batch(writes);
    return result.at(-1).results[0];
  } catch (e) {
    if (String(e).includes('stale_revision'))
      throw Object.assign(Error('Records changed. Refresh and try again.'), { status: 409 });
    throw e;
  }
}
export const audit = (ref, detail) => [
  'INSERT INTO job_events(ref,at,detail) VALUES(?,?,?)',
  ref,
  Date.now(),
  detail,
];
