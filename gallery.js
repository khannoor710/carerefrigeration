import sharp from 'sharp';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { requireAdmin } from './enquiries.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 10 * 1024 * 1024, fields: 2, fieldSize: 1024 },
});
async function compress(input) {
  const image = sharp(input, { limitInputPixels: 32_000_000 });
  const info = await image.metadata();
  if (!['png', 'jpeg', 'webp', 'gif'].includes(info.format)) throw Error('Invalid format');
  return image
    .rotate()
    .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}
export async function setupGallery(app, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS gallery (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, alt TEXT NOT NULL, uploadedAt TEXT,
 original INTEGER NOT NULL, visible INTEGER NOT NULL DEFAULT 1, image BLOB NOT NULL
 )`);
  const insert = db.prepare(
    'INSERT INTO gallery(id,title,alt,uploadedAt,original,image) VALUES (?,?,?,?,?,?)'
  );
  const defaults = JSON.parse(
    readFileSync(new URL('./public/gallery-data.json', import.meta.url), 'utf8')
  ).images;
  for (const item of [...defaults].reverse()) {
    const id =
      'original-' +
      item.src
        .split('/')
        .pop()
        .replace(/[^a-zA-Z0-9_-]/g, '-');
    if (db.prepare('SELECT 1 FROM gallery WHERE id=?').get(id)) continue;
    const image = await compress(fileURLToPath(new URL('./public' + item.src, import.meta.url)));
    insert.run(id, item.title, item.alt, item.uploadedAt || null, 1, image);
  }
  const list = () =>
    db
      .prepare(
        "SELECT id, '/api/gallery/images/' || id AS src,title,alt,uploadedAt FROM gallery WHERE visible=1 ORDER BY original ASC, rowid DESC"
      )
      .all();
  app.get('/api/gallery', (req, res) => res.json({ images: list() }));
  app.get('/api/gallery/images/:id', (req, res) => {
    const row = db.prepare('SELECT image FROM gallery WHERE id=? AND visible=1').get(req.params.id);
    if (!row) return res.sendStatus(404);
    res
      .set('Cache-Control', 'public, max-age=3600')
      .type('image/webp')
      .send(Buffer.from(row.image));
  });
  app.post('/api/gallery/upload', requireAdmin, upload.single('image'), async (req, res) => {
    const { title, alt } = req.body || {};
    if (!req.file || ![title, alt].every(v => typeof v === 'string' && v.trim() && v.length <= 240))
      return res
        .status(400)
        .json({ error: 'Choose an image and enter a title and alt text of up to 240 characters.' });
    let image;
    try {
      image = await compress(req.file.buffer);
    } catch {
      return res
        .status(400)
        .json({ error: 'Choose a valid JPEG, PNG, WebP or GIF up to 32 megapixels.' });
    }
    insert.run(randomUUID(), title.trim(), alt.trim(), new Date().toISOString(), 0, image);
    res.status(201).json({ success: true, totalImages: list().length });
  });
  app.delete('/api/gallery/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const deleted =
      db.prepare('DELETE FROM gallery WHERE id=? AND original=0').run(id).changes ||
      db.prepare('UPDATE gallery SET visible=0 WHERE id=? AND original=1 AND visible=1').run(id)
        .changes;
    if (!deleted) return res.sendStatus(404);
    res.json({ success: true });
  });
  app.post('/api/gallery/reset', requireAdmin, (req, res) => {
    db.exec('BEGIN; DELETE FROM gallery WHERE original=0; UPDATE gallery SET visible=1; COMMIT;');
    res.json({ success: true });
  });
}
