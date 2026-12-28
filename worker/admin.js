import { digest, error, json, limited, matches } from './common.js';

const columns = `ref,created,name,phone,email,appliance,issue,status,notes,version,
  CASE WHEN businessMail='Pending' AND unixepoch(created)<unixepoch()-60 THEN 'Unknown' ELSE businessMail END AS businessMail,
  CASE WHEN customerMail='Pending' AND unixepoch(created)<unixepoch()-60 THEN 'Unknown' ELSE customerMail END AS customerMail`;
const statuses = ['New', 'Contacted', 'Scheduled', 'Completed', 'Cancelled'];
const cookie = '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=';
const hash = (token, env) =>
  digest(JSON.stringify([token, env.ADMIN_USERNAME, env.ADMIN_PASSWORD]));

export async function login(request, body, env) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.trim().length < 16)
    return error(503, 'Admin access is not configured.');
  if (await limited(request, env.DB, 'login', 10))
    return error(429, 'Please try again in 15 minutes.');
  if (
    typeof body.password !== 'string' ||
    !(await matches(body.password, env.ADMIN_PASSWORD)) ||
    body.username !== (env.ADMIN_USERNAME || 'admin')
  )
    return error(401, 'Invalid username or password.');
  const token = crypto.randomUUID() + crypto.randomUUID();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
    env.DB.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').bind(
      await hash(token, env),
      now + 28800000
    ),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': '__Host-care=' + token + cookie + '28800' });
}
export async function session(request, env) {
  const token = request.headers
    .get('Cookie')
    ?.match(/(?:^|;\s*)__Host-care=([a-f0-9-]{72})(?:;|$)/)?.[1];
  if (!token || !env.ADMIN_PASSWORD) return null;
  return env.DB.prepare('SELECT token FROM sessions WHERE token=? AND expires>?')
    .bind(await hash(token, env), Date.now())
    .first();
}
export async function admin(method, url, body, db, user) {
  const route = url.pathname.slice('/api/admin/'.length);
  if (method === 'GET' && route === 'session') return json({ ok: true });
  if (method === 'POST' && route === 'logout') {
    await db.prepare('DELETE FROM sessions WHERE token=?').bind(user.token).run();
    return new Response(null, {
      status: 204,
      headers: { 'Set-Cookie': '__Host-care=' + cookie + '0', 'Cache-Control': 'no-store' },
    });
  }
  if (method === 'GET' && route === 'enquiries') {
    const cursor = Number(url.searchParams.get('before'));
    if (!Number.isSafeInteger(cursor) || cursor < 0) return error(400, 'Invalid page.');
    const rows = await db
      .prepare(
        'SELECT rowid AS pos,' +
          columns +
          ' FROM enquiries WHERE rowid<? ORDER BY rowid DESC LIMIT 101'
      )
      .bind(cursor || Number.MAX_SAFE_INTEGER)
      .all();
    const batch = rows.results.slice(0, 100);
    const headers = rows.results.length > 100 ? { 'X-Next-Page': String(batch.at(-1).pos) } : {};
    for (const row of batch) delete row.pos;
    return json(batch, 200, headers);
  }
  if (method === 'PATCH' && route.startsWith('enquiries/')) {
    const { status, notes, version } = body;
    if (
      !statuses.includes(status) ||
      typeof notes !== 'string' ||
      notes.length > 3000 ||
      !Number.isSafeInteger(version)
    )
      return error(400, 'Invalid enquiry fields.');
    const row = await db
      .prepare(
        'UPDATE enquiries SET status=?,notes=?,version=version+1 WHERE ref=? AND version=? RETURNING ' +
          columns
      )
      .bind(status, notes, route.slice('enquiries/'.length), version)
      .first();
    return row ? json(row) : error(409, 'Record changed. Refresh before editing.');
  }
  return error(404, 'Not found.');
}
