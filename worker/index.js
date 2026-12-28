import { json, error, matches } from './common.js';
import { admin, login, session } from './admin.js';
import { book, mailReady } from './booking.js';
import { gallery } from './gallery.js';

async function route(request, env, ctx) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method;
  const staging = env.APP_MODE === 'staging';
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!local && url.protocol !== 'https:') return error(403, 'HTTPS required.');
  if (method === 'GET' && path === '/healthz') {
    await env.DB.batch(
      ['enquiries', 'gallery', 'hidden_defaults', 'limits', 'sessions', 'mail_usage'].map(t =>
        env.DB.prepare('SELECT 1 FROM ' + t + ' LIMIT 1')
      )
    );
    if (
      env.APP_MODE === 'production' &&
      (!mailReady(env) || !(env.ADMIN_PASSWORD?.trim().length >= 16))
    )
      return error(503, 'Configuration incomplete.');
    return json({ ok: true });
  }
  if (staging) {
    if (
      !env.STAGING_PASSWORD ||
      env.STAGING_PASSWORD.length < 20 ||
      env.STAGING_PASSWORD === env.ADMIN_PASSWORD
    )
      return error(503, 'Staging unavailable.');
    if (
      !(await matches(
        request.headers.get('Authorization') || '',
        'Basic ' + btoa('tester:' + env.STAGING_PASSWORD)
      ))
    )
      return new Response(null, {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Care staging"' },
      });
  }
  if (!path.startsWith('/api/')) {
    if (['/admin', '/admin/'].includes(path)) url.pathname = '/';
    const asset = await env.ASSETS.fetch(new Request(url, request));
    if (staging && asset.headers.get('Content-Type')?.includes('text/html')) {
      const html = (await asset.text()).replace(
        '<div id="root">',
        '<div style="padding:9px;text-align:center;background:#ffeda8;color:#132c49;font-weight:bold">Staging · Test bookings only · No real visits</div><div id="root">'
      );
      const headers = new Headers(asset.headers);
      for (const name of ['Content-Length', 'Content-Encoding', 'ETag']) headers.delete(name);
      return new Response(html, { headers, status: asset.status });
    }
    return asset;
  }
  if (method === 'GET' && path === '/api/booking-options')
    return json({ emailEnabled: mailReady(env), staging });
  if (method === 'GET' && (path === '/api/gallery' || path.startsWith('/api/gallery/images/')))
    return gallery(request, path, env.DB);

  const isLogin = path === '/api/admin/login' && method === 'POST';
  const isBooking = path === '/api/ai/booking-confirmation' && method === 'POST';
  const user = isLogin || isBooking ? null : await session(request, env);
  if (!isLogin && !isBooking && !user) return error(401, 'Please sign in.');
  let body = {};
  if (method !== 'GET') {
    const origin = request.headers.get('Origin');
    if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site')
      return error(403, 'Please submit from our website.');
    const isJson = request.headers.get('Content-Type')?.split(';')[0] === 'application/json';
    if (
      !isJson &&
      (!path.startsWith('/api/gallery/') || request.headers.get('X-Care-Admin') !== '1')
    )
      return error(415, 'Invalid request format.');
    if (isJson && method !== 'DELETE') {
      const length = Number(request.headers.get('Content-Length'));
      if (!length || length > 20480) return error(400, 'Invalid request size.');
      body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return error(400, 'Invalid request.');
    }
  }
  if (isLogin) return login(request, body, env);
  if (isBooking) return book(request, body, env, ctx);
  if (path.startsWith('/api/admin/')) return admin(method, url, body, env.DB, user);
  if (path.startsWith('/api/gallery/')) return gallery(request, path, env.DB);
  return error(404, 'Not found.');
}

export default {
  async fetch(request, env, ctx) {
    try {
      const response = await route(request, env, ctx);
      if (env.APP_MODE !== 'staging') return response;
      const privateResponse = new Response(response.body, response);
      privateResponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
      privateResponse.headers.set('Cache-Control', 'private, no-store');
      return privateResponse;
    } catch {
      return error(503, 'Service temporarily unavailable. Please call us directly.');
    }
  },
};
