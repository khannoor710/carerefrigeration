import { json, error } from './common.js';
import { admin, login, session } from './admin.js';
import { book, mailReady } from './booking.js';
import { gallery } from './gallery.js';

import { tick } from './reminders.js';
import { track } from './leads.js';
import { pages } from '../config/catalog.js';
async function route(request, env, ctx) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method;
  const staging = env.APP_MODE === 'staging';
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!local && url.protocol !== 'https:') return error(403, 'HTTPS required.');
  if (!staging && env.APP_MODE !== 'production') return error(503, 'Unknown environment.');
  if (method === 'GET' && path === '/healthz') {
    await env.DB.batch(
      [
        'enquiries',
        'gallery',
        'hidden_defaults',
        'limits',
        'sessions',
        'mail_usage',
        'activity',
        'admin_state',
        'technicians',
        'job_events',
        'contracts',
        'contract_visits',
        'contact_preferences',
        'reminder_log',
      ].map(t => env.DB.prepare('SELECT 1 FROM ' + t + ' LIMIT 1'))
    );
    if (
      ((!staging || env.MAIL_DISABLED !== '1') && !mailReady(env)) ||
      !(env.ADMIN_PASSWORD?.trim().length >= 16)
    )
      return error(503, 'Configuration incomplete.');
    return json({ ok: true });
  }
  if (!path.startsWith('/api/')) {
    if (path === '/') url.pathname = '/index.html';
    if (['/admin', '/admin/'].includes(path)) url.pathname = '/admin.html';
    for (const { slug } of pages)
      if (path === '/' + slug || path === '/' + slug + '/')
        url.pathname = '/' + slug + '/index.html';
    return env.ASSETS.fetch(new Request(url, request));
  }
  if (method === 'GET' && path === '/api/booking-options')
    return json({ emailEnabled: mailReady(env), staging });
  if (method === 'GET' && (path === '/api/gallery' || path.startsWith('/api/gallery/images/')))
    return gallery(request, path, env.DB);

  const isLogin = path === '/api/admin/login' && method === 'POST';
  const isBooking = path === '/api/ai/booking-confirmation' && method === 'POST';
  const activity = path === '/api/activity' && method === 'POST';
  const user = isLogin || isBooking || activity ? null : await session(request, env);
  if (!isLogin && !isBooking && !activity && !user) return error(401, 'Please sign in.');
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
      if (!length || length > (isBooking ? 215040 : 20480))
        return error(400, 'Invalid request size.');
      body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return error(400, 'Invalid request.');
    }
  }
  if (activity) return track(request, env.DB, body);
  if (isLogin) return login(request, body, env);
  if (isBooking) return book(request, body, env, ctx);
  if (path.startsWith('/api/admin/')) return admin(method, url, body, env, user);
  if (path.startsWith('/api/gallery/')) return gallery(request, path, env.DB);
  return error(404, 'Not found.');
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(tick(env));
  },
  async fetch(request, env, ctx) {
    try {
      const response = await route(request, env, ctx);
      if (env.APP_MODE !== 'staging') return response;
      const privateResponse = new Response(response.body, response);
      privateResponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
      privateResponse.headers.set('Cache-Control', 'private, no-store');
      return privateResponse;
    } catch (e) {
      if (['localhost', '127.0.0.1'].includes(new URL(request.url).hostname)) console.error(e);
      return error(503, 'Service temporarily unavailable. Please call us directly.');
    }
  },
};
