import defaults from '../public/gallery-data.json' with { type: 'json' };
import { clean, error, json } from './common.js';
const originals = defaults.images.map((item, i) => ({
  ...item,
  uploadedAt: item.uploadedAt || null,
  id: 'original-' + i,
  src: '/gallery/default-' + i + '.webp',
}));

async function list(db, latest = false) {
  const [uploaded, hidden] = await db.batch([
    db.prepare(
      "SELECT id,title,alt,uploadedAt,'/api/gallery/images/' || id AS src FROM gallery ORDER BY rowid DESC" +
        (latest ? ' LIMIT 6' : '')
    ),
    db.prepare('SELECT id FROM hidden_defaults'),
  ]);
  const removed = new Set(hidden.results.map(row => row.id));
  const all = uploaded.results.concat(originals.filter(image => !removed.has(image.id)));
  return latest ? all.slice(0, 6) : all;
}

export async function gallery(request, path, db) {
  if (request.method === 'GET') {
    if (path === '/api/gallery')
      return json({
        images: await list(db, new URL(request.url).searchParams.get('latest') === '6'),
      });
    if (path.startsWith('/api/gallery/images/')) {
      const row = await db
        .prepare('SELECT image,mime FROM gallery WHERE id=?')
        .bind(path.split('/').pop())
        .first();
      if (row)
        return new Response(new Uint8Array(row.image), {
          headers: {
            'Content-Type': row.mime,
            'Cache-Control': 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'",
          },
        });
    }
    return error(404, 'Image not found.');
  }
  if (request.method === 'POST' && path === '/api/gallery/reset') {
    await db.batch([db.prepare('DELETE FROM gallery'), db.prepare('DELETE FROM hidden_defaults')]);
    return json({ success: true });
  }
  if (request.method === 'DELETE') {
    const id = path.slice('/api/gallery/'.length);
    const original = originals.some(item => item.id === id);
    const result = await db
      .prepare(
        original
          ? 'INSERT OR IGNORE INTO hidden_defaults(id) VALUES(?)'
          : 'DELETE FROM gallery WHERE id=?'
      )
      .bind(id)
      .run();
    return result.meta.changes ? json({ success: true }) : error(404, 'Image not found.');
  }
  if (request.method === 'POST' && path === '/api/gallery/upload') {
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size > 1550000) return error(413, 'Use a smaller image.');
    const data = await request.formData().catch(() => null);
    const file = data?.get('image'),
      title = clean(data?.get('title')),
      alt = clean(data?.get('alt'));
    if (
      !file?.size ||
      file.size > 1500000 ||
      !title ||
      !alt ||
      title.length > 240 ||
      alt.length > 240
    )
      return error(400, 'Choose an image and enter a title and alt text of up to 240 characters.');
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const tag = i => String.fromCharCode(...bytes.slice(i, i + 4));
    const webp =
      tag(0) === 'RIFF' &&
      tag(8) === 'WEBP' &&
      ['VP8 ', 'VP8X', 'VP8L'].includes(tag(12)) &&
      new DataView(buffer).getUint32(4, true) === file.size - 8;
    const jpeg =
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[2] === 255 &&
      bytes.at(-2) === 255 &&
      bytes.at(-1) === 217;
    if (bytes.length < 32 || !(webp || jpeg))
      return error(400, 'Invalid image. Choose another photo.');
    // Keep room for customer records on D1 Free, even with simultaneous uploads.
    const result = await db
      .prepare(
        `INSERT INTO gallery(id,title,alt,uploadedAt,mime,image)
      SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(length(image)),0) FROM gallery)+?<=350000000`
      )
      .bind(
        crypto.randomUUID(),
        title,
        alt,
        new Date().toISOString(),
        webp ? 'image/webp' : 'image/jpeg',
        buffer,
        file.size
      )
      .run();
    if (!result.meta.changes)
      return error(507, 'Gallery full. Delete older uploads before adding a photo.');
    return json({ success: true, totalImages: (await list(db)).length }, 201);
  }
  return error(404, 'Not found.');
}
