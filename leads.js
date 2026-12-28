import sharp from 'sharp';
import { channels, pages } from './config/catalog.js';

const pageLabels = ['home', ...pages.map(item => item.slug)];
const eventNames = ['view', 'call', 'whatsapp', 'maps'];
export function setupLeads(app, db, limit) {
  const current = new Set(
    db
      .prepare('PRAGMA table_info(enquiries)')
      .all()
      .map(c => c.name)
  );
  // Additive for existing volumes; old enquiries remain usable.
  for (const [column, type] of Object.entries({
    locality: "TEXT DEFAULT ''",
    preferredDate: "TEXT DEFAULT ''",
    preferredTime: "TEXT DEFAULT ''",
    channel: "TEXT DEFAULT 'Unattributed'",
    amount: 'INTEGER',
    photo: 'BLOB',
  })) {
    if (!current.has(column)) db.exec('ALTER TABLE enquiries ADD COLUMN ' + column + ' ' + type);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS activity(
 day TEXT, event TEXT, channel TEXT, page TEXT, total INTEGER NOT NULL,
 PRIMARY KEY(day,event,channel,page))`);
  const prune = () => {
    db.exec(`UPDATE enquiries SET photo=NULL WHERE photo IS NOT NULL AND created < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days');
   DELETE FROM activity WHERE day < date('now','+330 minutes','-90 days')`);
  };
  prune();
  let lastPruned = Date.now();
  app.use('/api/ai/booking-confirmation', (req, res, next) => {
    if (Date.now() - lastPruned > 86400000) {
      prune();
      lastPruned = Date.now();
    }
    next();
  });
  const increment = db.prepare(`INSERT INTO activity VALUES(date('now','+330 minutes'),?,?,?,1)
 ON CONFLICT(day,event,channel,page) DO UPDATE SET total=total+1`);
  app.post('/api/activity', limit(120), (req, res) => {
    const { event, channel, page } = req.body || {};
    if (
      !req.is('application/json') ||
      req.get('Sec-Fetch-Site') === 'cross-site' ||
      !eventNames.includes(event) ||
      !channels.includes(channel) ||
      !pageLabels.includes(page)
    )
      return res.sendStatus(400);
    increment.run(event, channel, page);
    res.sendStatus(204);
  });
  // Mounted after requireAdmin. Only return aggregate counts to signed-in staff.
  app.get('/api/admin/activity', (req, res) => {
    prune();
    res.json(
      db
        .prepare(
          `SELECT event,channel,page,sum(total) AS total FROM activity
   WHERE day>=date('now','+330 minutes','-29 days') GROUP BY event,channel,page`
        )
        .all()
    );
  });
  app.get('/api/admin/enquiries/:ref/photo', (req, res) => {
    const row = db
      .prepare(
        `SELECT photo FROM enquiries WHERE ref=? AND photo IS NOT NULL
   AND created>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')`
      )
      .get(req.params.ref);
    if (!row) return res.sendStatus(404);
    res.type('image/webp').send(Buffer.from(row.photo));
  });
}
export async function bookingExtras(body, db) {
  const { locality = '', preferredDate = '', preferredTime = '', photo = '' } = body;
  const channel = channels.includes(body.channel) ? body.channel : channels[0];
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  if (
    typeof locality !== 'string' ||
    locality.length > 70 ||
    /[\r\n]/.test(locality) ||
    typeof preferredDate !== 'string' ||
    (preferredDate &&
      (!/^\d{4}-\d\d-\d\d$/.test(preferredDate) ||
        preferredDate < today ||
        !Number.isFinite(Date.parse(preferredDate)) ||
        new Date(preferredDate).toISOString().slice(0, 10) !== preferredDate)) ||
    !['', 'Morning', 'Afternoon', 'Evening'].includes(preferredTime)
  )
    throw Error('Check your locality and preferred visit time.');
  let image = null;
  if (photo) {
    if (
      typeof photo !== 'string' ||
      photo.length > 190000 ||
      !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(photo)
    )
      throw Error('Please choose another photo.');
    try {
      const input = sharp(Buffer.from(photo.split(',')[1], 'base64'), {
        limitInputPixels: 1000000,
      });
      if ((await input.metadata()).format !== 'jpeg') throw Error();
      image = await input
        .rotate()
        .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 68 })
        .toBuffer();
    } catch {
      throw Error('Invalid photo. Choose a different image or submit without it.');
    }
    // The seven on-volume snapshots also include attachments.
    if (
      db.prepare('SELECT coalesce(sum(length(photo)),0) AS bytes FROM enquiries').get().bytes +
        image.length >
      20 * 1024 * 1024
    )
      throw Error('Photo storage is full. Please remove the photo to submit.');
  }
  return { locality: locality.trim(), preferredDate, preferredTime, channel, image };
}
