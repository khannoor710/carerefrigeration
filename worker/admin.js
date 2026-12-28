import { digest, error, json, limited, matches } from './common.js';

import { jobChange, Problem, nameOf } from '../jobRules.js';
import { check } from '../contractRules.js';
import { all, first, audit, commit, revision } from './store.js';
import { maintenance } from './maintenance.js';
const columns = `locality,preferredDate,preferredTime,channel,amount,photo IS NOT NULL AS hasPhoto,
 technicianId,visitAt,duration,followUpAt,followUpNote,completedAt,ref,created,name,phone,email,appliance,issue,status,notes,version,
  CASE WHEN businessMail='Pending' AND unixepoch(created)<unixepoch()-60 THEN 'Unknown' ELSE businessMail END AS businessMail,
  CASE WHEN customerMail='Pending' AND unixepoch(created)<unixepoch()-60 THEN 'Unknown' ELSE customerMail END AS customerMail`;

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
export async function admin(method, url, body, env, user) {
  const db = env.DB;
  const route = url.pathname.slice('/api/admin/'.length);
  if (method === 'GET' && route === 'session') return json({ ok: true });
  if (method === 'POST' && route === 'logout') {
    await db.prepare('DELETE FROM sessions WHERE token=?').bind(user.token).run();
    return new Response(null, {
      status: 204,
      headers: { 'Set-Cookie': '__Host-care=' + cookie + '0', 'Cache-Control': 'no-store' },
    });
  }
  try {
    if (route === 'maintenance' || route.startsWith('maintenance/'))
      return await maintenance(method, route, body, env);
    if (method === 'GET' && route === 'activity')
      return json(
        await all(
          db,
          "SELECT event,channel,page,sum(total) AS total FROM activity WHERE day>=date('now','+330 minutes','-29 days') GROUP BY event,channel,page"
        )
      );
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
    if (method === 'GET' && route === 'technicians')
      return json(await all(db, 'SELECT * FROM technicians ORDER BY active DESC,name'));
    const match = /^enquiries\/([^/]+)(?:\/(history|photo))?$/.exec(route);
    if (method === 'GET' && match) {
      const [, ref, kind] = match;
      if (kind === 'photo') {
        const row = await first(
          db,
          "SELECT photo FROM enquiries WHERE ref=? AND photo IS NOT NULL AND created>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')",
          ref
        );
        if (!row) return error(404, 'Photo unavailable.');
        const bytes = new Uint8Array(row.photo);
        return new Response(bytes, {
          headers: {
            'Content-Type': bytes[0] === 255 ? 'image/jpeg' : 'image/webp',
            'Content-Security-Policy': "default-src 'none'",
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, no-store',
          },
        });
      }
      if (kind === 'history') {
        const job = await first(db, 'SELECT phone FROM enquiries WHERE ref=?', ref);
        check(job, 'Enquiry not found.', 404);
        const jobs = await all(
          db,
          'SELECT ref FROM enquiries WHERE phone=? ORDER BY created DESC',
          job.phone
        );
        const events = await all(
          db,
          'SELECT job_events.ref,at,detail FROM job_events JOIN enquiries USING(ref) WHERE phone=? ORDER BY at DESC,id DESC',
          job.phone
        );
        return json({ refs: jobs.map(j => j.ref), events });
      }
    }
    const rev = await revision(db);
    if (method === 'POST' && route === 'technicians') {
      const name = nameOf(body.name);
      check(name && name.length <= 70, 'Enter a technician name up to 70 characters.');
      check(
        !(await first(db, 'SELECT 1 FROM technicians WHERE name=?', name)),
        'A technician with this name already exists.',
        409
      );
      return json(
        await commit(db, rev, [['INSERT INTO technicians(name) VALUES(?) RETURNING *', name]])
      );
    }
    if (method === 'PATCH' && /^technicians\/\d+$/.test(route)) {
      const id = route.split('/')[1];
      check(typeof body.active === 'boolean', 'Choose an availability status.');
      check(
        await first(db, 'SELECT 1 FROM technicians WHERE id=?', id),
        'Technician not found.',
        404
      );
      if (!body.active)
        check(
          !(await first(
            db,
            "SELECT 1 FROM enquiries WHERE technicianId=? AND status NOT IN ('Completed','Cancelled')",
            id
          )),
          'Reassign or close open enquiries before archiving this technician.',
          409
        );
      return json(
        await commit(db, rev, [
          ['UPDATE technicians SET active=? WHERE id=? RETURNING *', Number(body.active), id],
        ])
      );
    }
    if (method === 'PATCH' && match && !match[2]) {
      const query = 'SELECT ' + columns + ' FROM enquiries WHERE ref=?';
      const old = await first(db, query, match[1]);
      check(old, 'Enquiry not found.', 404);
      const {
        technicianId = old.technicianId,
        visitAt = old.visitAt,
        duration = old.duration,
      } = body;
      const person = Number.isSafeInteger(technicianId)
        ? await first(db, 'SELECT * FROM technicians WHERE id=?', technicianId)
        : null;
      const conflict =
        person && Number.isSafeInteger(visitAt) && Number.isSafeInteger(duration)
          ? await first(
              db,
              "SELECT ref FROM enquiries WHERE technicianId=? AND status='Scheduled' AND ref<>? AND visitAt<? AND visitAt+duration*60000>? LIMIT 1",
              technicianId,
              old.ref,
              visitAt + duration * 60000,
              visitAt
            )
          : null;
      const v = jobChange(old, body, person, conflict);
      if (!v.changes.length) return json(old);
      return json(
        await commit(db, rev, [
          [
            'UPDATE enquiries SET status=?,notes=?,amount=?,technicianId=?,visitAt=?,duration=?,followUpAt=?,followUpNote=?,completedAt=?,version=version+1 WHERE ref=? AND version=?',
            v.status,
            v.notes,
            v.amount,
            v.technicianId,
            v.visitAt,
            v.duration,
            v.followUpAt,
            v.followUpNote,
            v.completedAt,
            old.ref,
            v.version,
          ],
          audit(old.ref, v.changes.join('\n')),
          [query, old.ref],
        ])
      );
    }
    return error(404, 'Not found.');
  } catch (e) {
    const code = e instanceof Problem ? e.code : e.status;
    if ([400, 404, 409].includes(code)) return error(code, e.message);
    throw e;
  }
}
