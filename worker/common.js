export const json = (value, status = 200, headers = {}) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const error = (status, message) => json({ error: message }, status);
export const clean = value => (typeof value === 'string' ? value.trim() : '');
const bytes = value => new TextEncoder().encode(value);
export async function digest(value) {
  const data = await crypto.subtle.digest('SHA-256', bytes(value));
  return Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('');
}
export async function matches(input, expected) {
  const [a, b] = await Promise.all(
    [input, expected].map(v => crypto.subtle.digest('SHA-256', bytes(v)))
  );
  return crypto.subtle.timingSafeEqual(a, b);
}

export async function limited(request, db, name, max) {
  const now = Date.now();
  const bucket = await digest(name + ':' + (request.headers.get('CF-Connecting-IP') || 'local'));
  const [, result] = await db.batch([
    db.prepare('DELETE FROM limits WHERE expires <= ?').bind(now),
    db
      .prepare(
        `INSERT INTO limits(bucket,expires,hits) VALUES(?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits < ? RETURNING hits`
      )
      .bind(bucket, now + 900000, max),
  ]);
  return !result.results.length;
}
