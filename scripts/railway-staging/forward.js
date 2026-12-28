// Standalone bridge for old staging bookmarks. No DB access, mail or timers.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const target = 'https://care-refrigeration-staging.khannoor710.workers.dev';
export function forward(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const path = req.url.split('?')[0];
  if (path === '/healthz' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end('{"ok":true}');
  }
  // Never redirect credentials or replay a POST from a stale page.
  if (!['GET', 'HEAD'].includes(req.method) || path.startsWith('/api/')) {
    res.writeHead(410, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify({ error: 'Staging has moved. Reopen ' + target + ' to continue.' })
    );
  }
  const route = /^\/(?:[a-z0-9-]+\/?)?$/.test(path)
    ? path
    : path === '/admin.html'
      ? '/admin'
      : '/';
  res.writeHead(302, { Location: target + route });
  res.end();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.APP_MODE !== 'staging' || process.env.RAILWAY_SERVICE_NAME !== 'care-staging')
    throw Error('Only for care-staging.');
  createServer(forward).listen(Number(process.env.PORT) || 3001, '0.0.0.0');
}
