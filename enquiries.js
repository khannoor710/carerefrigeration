import { production, behindProxy, mailDisabled, staging, privateStaging } from './loadEnv.js';
import createStore from 'memorystore';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import session from 'express-session';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { sendBookingEmails } from './services/emailService.js';

import { catalog } from './config/catalog.js';
import { setupLeads, bookingExtras } from './leads.js';
const services = catalog.map(item => item.name);
const statuses = ['New', 'Contacted', 'Scheduled', 'Completed', 'Cancelled'];
const digest = value => createHash('sha256').update(value).digest();
const limit = max =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    message: { error: 'Too many requests. Please try again in 15 minutes.' },
  });
const clean = v => (typeof v === 'string' ? v.trim() : '');
const escapeHtml = value =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export function requireAdmin(req, res, next) {
  if (!req.session?.admin) return res.status(401).json({ error: 'Please sign in.' });
  if (req.method !== 'GET' && !req.is('application/json') && req.get('X-Care-Admin') !== '1')
    return res.sendStatus(403);
  next();
}

export function setup(app, db) {
  const SessionStore = createStore(session);
  db.exec(`CREATE TABLE IF NOT EXISTS enquiries(
 ref TEXT PRIMARY KEY, requestKey TEXT UNIQUE NOT NULL, created TEXT NOT NULL,
 name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, appliance TEXT NOT NULL, issue TEXT NOT NULL,
 status TEXT DEFAULT 'New', notes TEXT DEFAULT '', version INTEGER DEFAULT 0,
 businessMail TEXT DEFAULT 'Pending',customerMail TEXT DEFAULT 'Pending');
 CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries(created);
 UPDATE enquiries SET businessMail='Unknown' WHERE businessMail='Pending';
 UPDATE enquiries SET customerMail='Unknown' WHERE customerMail='Pending';`);
  app.use(
    helmet({
      referrerPolicy: { policy: 'same-origin' },
      strictTransportSecurity: production ? undefined : false,
      contentSecurityPolicy: production
        ? { directives: { 'img-src': ["'self'", 'data:', 'blob:'] } }
        : false,
    })
  );
  if (behindProxy) app.set('trust proxy', 1);
  if (staging) {
    const expected = privateStaging
      ? digest('Basic ' + Buffer.from('tester:' + process.env.STAGING_PASSWORD).toString('base64'))
      : null;
    app.use((req, res, next) => {
      res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' });
      if (req.path === '/healthz' && req.method === 'GET') return next();
      if (production && !req.secure) return res.sendStatus(403);
      if (expected && !timingSafeEqual(expected, digest(req.get('authorization') || ''))) {
        res.set('WWW-Authenticate', 'Basic realm="Care staging"');
        return res.sendStatus(401);
      }
      next();
    });
  }
  app.use(
    '/api',
    session({
      name: 'care.sid',
      store: new SessionStore({ checkPeriod: 3600000, max: 100 }),
      secret: randomBytes(32).toString('hex'),
      saveUninitialized: false,
      resave: false,
      cookie: { httpOnly: true, sameSite: 'strict', secure: production, maxAge: 8 * 3600000 },
    })
  );
  app.use('/api/admin', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && !req.is('application/json')) return res.sendStatus(415);
    next();
  });
  app.post('/api/admin/login', limit(10), (req, res, next) => {
    if (production && !req.secure) return res.status(400).json({ error: 'Sign in over HTTPS.' });
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 16)
      return res.status(503).json({ error: 'Admin access is not configured.' });
    if (
      !timingSafeEqual(
        digest(typeof req.body?.password === 'string' ? req.body.password : ''),
        digest(password)
      ) ||
      req.body?.username !== (process.env.ADMIN_USERNAME || 'admin')
    )
      return res.status(401).json({ error: 'Invalid username or password.' });
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.admin = true;
      res.json({ ok: true });
    });
  });
  app.use('/api/admin', requireAdmin);
  app.get('/api/admin/session', (req, res) => res.json({ ok: true }));
  app.post('/api/admin/logout', (req, res, next) =>
    req.session.destroy(err => {
      if (err) return next(err);
      res.clearCookie('care.sid');
      res.sendStatus(204);
    })
  );
  setupLeads(app, db, limit);
  const columns =
    'ref,created,name,phone,email,appliance,issue,status,notes,version,businessMail,customerMail,locality,preferredDate,preferredTime,channel,amount,photo IS NOT NULL AS hasPhoto';
  app.get('/api/admin/enquiries', (req, res) =>
    res.json(db.prepare('SELECT ' + columns + ' FROM enquiries ORDER BY created DESC').all())
  );
  app.patch('/api/admin/enquiries/:ref', (req, res) => {
    const { status, notes, version, amount } = req.body || {};
    if (
      !statuses.includes(status) ||
      typeof notes !== 'string' ||
      notes.length > 3000 ||
      (amount != null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 10000000)) ||
      !Number.isSafeInteger(version)
    )
      return res.sendStatus(400);
    const updated = db
      .prepare(
        'UPDATE enquiries SET status=?,notes=?,amount=CASE WHEN ? THEN ? ELSE amount END,version=version+1 WHERE ref=? AND version=? RETURNING ' +
          columns
      )
      .get(status, notes, Number(amount !== undefined), amount ?? null, req.params.ref, version);
    if (!updated) return res.status(409).json({ error: 'Record changed. Refresh before editing.' });
    res.json(updated);
  });
  app.get('/api/booking-options', (req, res) => {
    res.set('Cache-Control', 'no-store').json({ emailEnabled: !mailDisabled, staging });
  });
  app.post('/api/ai/booking-confirmation', limit(20), async (req, res) => {
    if (
      !req.is('application/json') ||
      req.body?.website ||
      req.get('Sec-Fetch-Site') === 'cross-site'
    )
      return res.status(400).json({ error: 'Please submit the form from our website.' });
    const { name, phone, email, appliance, issue } = Object.fromEntries(
      ['name', 'phone', 'email', 'appliance', 'issue'].map(k => [k, clean(req.body?.[k])])
    );
    const key = req.get('Idempotency-Key') || randomBytes(16).toString('hex');
    if (
      !/^[a-zA-Z0-9-]{16,80}$/.test(key) ||
      !name ||
      name.length > 100 ||
      !services.includes(appliance) ||
      !issue ||
      issue.length > 2000 ||
      phone.length > 18 ||
      !/^(?:\+?91|0)?[6-9]\d{9}$/.test(phone.replaceAll(' ', '')) ||
      email.length > 254 ||
      (email && !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email))
    )
      return res
        .status(400)
        .json({ error: 'Check your details and enter a valid Indian mobile number.' });
    const mobile = '+91' + phone.replaceAll(' ', '').slice(-10);
    let extra;
    try {
      extra = await bookingExtras(req.body, db);
    } catch (error) {
      const message = error.code ? 'Could not process the attachment.' : error.message;
      return res.status(400).json({ error: message });
    }
    const { locality, preferredDate, preferredTime, channel, image } = extra;
    const requestKey = digest(
      JSON.stringify([
        key,
        name,
        mobile,
        email,
        appliance,
        issue,
        locality,
        preferredDate,
        preferredTime,
      ])
    ).toString('hex');
    const existing = db.prepare('SELECT ref FROM enquiries WHERE requestKey=?').get(requestKey);
    if (!existing) {
      const recent = db
        .prepare(
          'SELECT count(*) AS count FROM enquiries WHERE created>=? AND (phone=? OR (length(email)>0 AND lower(email)=lower(?)))'
        )
        .get(new Date(Date.now() - 900000).toISOString(), mobile, email);
      if (recent.count >= 3)
        return res.status(429).json({
          error:
            'We already have recent requests for this contact. Please call us for urgent help.',
        });
    }
    const ref = 'CR-' + randomBytes(6).toString('hex').toUpperCase();
    const inserted = db
      .prepare(
        'INSERT INTO enquiries(ref,requestKey,created,name,phone,email,appliance,issue,locality,preferredDate,preferredTime,channel,photo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(requestKey) DO NOTHING'
      )
      .run(
        ref,
        requestKey,
        new Date().toISOString(),
        name,
        mobile,
        email,
        appliance,
        issue,
        locality,
        preferredDate,
        preferredTime,
        channel,
        image
      ).changes;
    const bookingRef = inserted
      ? ref
      : db.prepare('SELECT ref FROM enquiries WHERE requestKey=?').get(requestKey).ref;
    const confirmation = mailDisabled
      ? 'Preview request saved. Reference ' +
        bookingRef +
        '. No email was sent and no callback was scheduled.'
      : staging
        ? 'Test request saved. Reference ' +
          bookingRef +
          '. Notifications are restricted to the test inbox. No visit will be arranged.'
        : 'Your request has been saved. Reference ' +
          bookingRef +
          '. We aim to call you within 2–3 business hours to arrange a visit.';
    res.status(inserted ? 201 : 200).json({ success: true, confirmation, bookingRef });
    if (!inserted) return;
    if (mailDisabled) {
      db.prepare("UPDATE enquiries SET businessMail='Disabled',customerMail=? WHERE ref=?").run(
        email ? 'Disabled' : 'Not requested',
        ref
      );
      return;
    }
    sendBookingEmails({
      name: escapeHtml(name),
      phone: mobile,
      email: staging && email ? process.env.STAGING_INBOX : email,
      appliance,
      issue: escapeHtml(
        [
          issue,
          locality && 'Area: ' + locality,
          (preferredDate || preferredTime) &&
            'Preferred visit (unconfirmed): ' +
              [preferredDate, preferredTime].filter(Boolean).join(' '),
        ]
          .filter(Boolean)
          .join(' · ')
      ),
      bookingRef,
      confirmationMessage: confirmation,
    })
      .catch(() => ({}))
      .then(result => {
        db.prepare('UPDATE enquiries SET businessMail=?,customerMail=? WHERE ref=?').run(
          result.business?.success ? 'Sent' : 'Failed',
          email ? (result.customer?.success ? 'Sent' : 'Failed') : 'Not requested',
          ref
        );
      })
      .catch(() => console.error('Could not update notification status', ref));
  });
}
