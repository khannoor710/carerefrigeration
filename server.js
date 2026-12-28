import { directory, production, validateConfig, staging } from './loadEnv.js';
import express from 'express';
import multer from 'multer';
import { setup } from './enquiries.js';
import { setupGallery } from './gallery.js';
import { openStore, scheduleSnapshots } from './storage.js';
import { fileURLToPath } from 'node:url';
import { accessSync, constants, readFileSync } from 'node:fs';
import { join } from 'node:path';

process.umask(0o077);
validateConfig();
const app = express();
const db = openStore();
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
if (production) accessSync(join(dist, 'index.html'), constants.R_OK);
app.use(express.json({ limit: '20kb' }));
setup(app, db);
await setupGallery(app, db);
scheduleSnapshots(db);
app.get('/healthz', (req, res) => {
  try {
    accessSync(directory, constants.W_OK);
    db.prepare('SELECT 1 FROM enquiries LIMIT 1').get();
    db.prepare('SELECT 1 FROM gallery LIMIT 1').get();
    res.set('Cache-Control', 'no-store').json({ ok: true });
  } catch {
    res.sendStatus(503);
  }
});
app.use('/api', (req, res) => res.sendStatus(404));
if (production) {
  if (staging) {
    const banner =
      '<div style="padding:9px;text-align:center;background:#ffeda8;color:#132c49;font-weight:bold">Staging · Test bookings only · No real visits</div>';
    const html = readFileSync(join(dist, 'index.html'), 'utf8').replace(
      '<div id="root">',
      banner + '<div id="root">'
    );
    app.get(['/', '/index.html', '/admin', '/admin/'], (req, res) => res.type('html').send(html));
  }
  app.use(express.static(dist));
  app.get(['/admin', '/admin/'], (req, res) => res.sendFile(join(dist, 'index.html')));
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const invalid =
    error instanceof multer.MulterError || error.status === 400 || error.status === 413;
  if (!invalid) console.error('Request failed', error.code || error.name);
  res.status(invalid ? 400 : 500).json({
    error: invalid
      ? 'Invalid request. Check file size and fields.'
      : 'Unable to process request. Please try again.',
  });
});
const listener = app.listen(process.env.PORT || 3001, production ? '0.0.0.0' : '127.0.0.1', () => {
  console.info('Backend server running on http://localhost:' + listener.address().port);
});
process.on('SIGTERM', () => listener.close());
