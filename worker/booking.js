import {
  generateBusinessEmailHTML,
  generateCustomerEmailHTML,
} from '../services/emailTemplates.js';
import { clean, digest, error, json, limited } from './common.js';

import { catalog } from '../config/catalog.js';
import { extras } from './leads.js';
const appliances = catalog.map(a => a.name);
const address = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const escape = value =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export function mailReady(env) {
  if (
    env.MAIL_DISABLED !== '0' ||
    !env.RESEND_API_KEY ||
    !env.BUSINESS_EMAIL ||
    !address.test(env.BUSINESS_EMAIL)
  )
    return false;
  const from = env.EMAIL_FROM?.match(/^[^<>\r\n]+<([^<>]+)>$/)?.[1] || env.EMAIL_FROM;
  if (!from || !address.test(from)) return false;
  if (env.APP_MODE === 'staging') return env.STAGING_INBOX === env.BUSINESS_EMAIL;
  return env.APP_MODE === 'production' && !env.STAGING_INBOX && !/@resend\.dev$/i.test(from);
}
export async function reserve(env) {
  // Reserve BEFORE contacting Resend. Even failed or ambiguous sends consume a slot.
  // 90/day x 31 days <= 2790/month. Never enable paid overflow.
  const day = new Date().toISOString().slice(0, 10);
  const slot = await env.DB.prepare(
    `INSERT INTO mail_usage(day,sent) VALUES(?,1)
    ON CONFLICT(day) DO UPDATE SET sent=sent+1 WHERE sent<90 RETURNING sent`
  )
    .bind(day)
    .first();
  return !!slot;
}
async function send(env, ref, kind, to, subject, html) {
  if (!mailReady(env) || !(await reserve(env))) return 'Quota reached';
  const staging = env.APP_MODE === 'staging';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': ref + '-' + kind,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: staging ? env.STAGING_INBOX : to,
        subject: (staging ? '[STAGING TEST] ' : '') + subject + ref,
        html,
      }),
    });
    if (response.status === 429) return 'Rate limited';
    if (!response.ok) return 'Failed';
    return (await response.json()).id ? 'Sent' : 'Unknown';
  } catch {
    return 'Unknown';
  }
}

async function notify(env, ref, confirmation, { name, phone, email, appliance, issue }) {
  const staging = env.APP_MODE === 'staging';
  const contact = staging && email ? env.STAGING_INBOX : email;
  const business = await send(
    env,
    ref,
    'business',
    env.BUSINESS_EMAIL,
    '🚨 New Service Request - ',
    generateBusinessEmailHTML(
      escape(name),
      appliance,
      escape(issue),
      phone,
      escape(contact),
      ref,
      staging
    )
  );
  await env.DB.prepare('UPDATE enquiries SET businessMail=? WHERE ref=?').bind(business, ref).run();
  if (email) {
    const customer = await send(
      env,
      ref,
      'customer',
      email,
      'Service Request Received - ',
      generateCustomerEmailHTML(escape(name), appliance, escape(issue), confirmation, ref, staging)
    );
    await env.DB.prepare('UPDATE enquiries SET customerMail=? WHERE ref=?')
      .bind(customer, ref)
      .run();
  }
}

export async function book(request, body, env, ctx) {
  const db = env.DB;
  if (await limited(request, db, 'booking', 20))
    return error(429, 'Please try again in 15 minutes.');
  if (body.website) return error(400, 'Please submit the form from our website.');
  const [name, phone, email, appliance, issue] = [
    'name',
    'phone',
    'email',
    'appliance',
    'issue',
  ].map(k => clean(body[k]));
  const key = request.headers.get('Idempotency-Key') || crypto.randomUUID();
  if (
    !/^[a-zA-Z0-9-]{16,80}$/.test(key) ||
    !name ||
    name.length > 100 ||
    !appliances.includes(appliance) ||
    !issue ||
    issue.length > 2000 ||
    phone.length > 18 ||
    !/^(?:\+?91|0)?[6-9]\d{9}$/.test(phone.replaceAll(' ', '')) ||
    email.length > 254 ||
    (email && !address.test(email))
  ) {
    return error(400, 'Check your details and enter a valid Indian mobile number.');
  }
  const mobile = '+91' + phone.replaceAll(' ', '').slice(-10);
  let extra;
  try {
    extra = extras(body);
  } catch {
    return error(400, 'Check your locality, visit preferences and photo.');
  }
  const { locality, preferredDate, preferredTime, channel, photo } = extra;
  const requestKey = await digest(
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
  );

  const ref = 'CR-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
  const mail = mailReady(env);
  const preview =
    env.APP_MODE === 'preview' || (env.APP_MODE === 'staging' && env.MAIL_DISABLED === '1');
  const state = mail ? 'Pending' : preview ? 'Disabled' : 'Not configured';
  // Enforce the contact cap and deduplication in a single SQLite statement.
  const result = await db
    .prepare(
      `INSERT INTO enquiries
    (ref,requestKey,created,name,phone,email,appliance,issue,businessMail,customerMail,locality,preferredDate,preferredTime,channel,photo)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM enquiries WHERE created>=?
      AND (phone=? OR (length(email)>0 AND lower(email)=lower(?))))<3
    AND (?=0 OR (SELECT coalesce(sum(length(photo)),0) FROM enquiries)+?<=20971520)
    ON CONFLICT(requestKey) DO NOTHING RETURNING ref`
    )
    .bind(
      ref,
      requestKey,
      new Date().toISOString(),
      name,
      mobile,
      email,
      appliance,
      issue,
      state,
      email ? state : 'Not requested',
      locality,
      preferredDate,
      preferredTime,
      channel,
      photo,
      new Date(Date.now() - 900000).toISOString(),
      mobile,
      email,
      photo?.byteLength || 0,
      photo?.byteLength || 0
    )
    .first();
  const existing =
    result ||
    (await db.prepare('SELECT ref FROM enquiries WHERE requestKey=?').bind(requestKey).first());
  if (
    !existing &&
    photo &&
    (await db
      .prepare('SELECT coalesce(sum(length(photo)),0) AS bytes FROM enquiries')
      .first('bytes')) +
      photo.byteLength >
      20971520
  )
    return error(400, 'Photo storage is full. Remove the photo to submit.');
  if (!existing)
    return error(
      429,
      'We already have recent requests for this contact. Please call us for urgent help.'
    );
  const bookingRef = existing.ref;
  const confirmation = preview
    ? 'Preview request saved. Reference ' +
      bookingRef +
      '. No email was sent and no callback was scheduled.'
    : env.APP_MODE === 'staging'
      ? 'Test request saved. Reference ' +
        bookingRef +
        '. Notifications are restricted to the test inbox. No visit will be arranged.'
      : 'Your request has been saved. Reference ' +
        bookingRef +
        '. We aim to call you within 2–3 business hours to arrange a visit.';
  if (result && mail)
    ctx.waitUntil(
      notify(env, ref, confirmation, {
        name,
        phone: mobile,
        email,
        appliance,
        issue: [
          issue,
          locality && 'Area: ' + locality,
          (preferredDate || preferredTime) &&
            'Preferred visit (unconfirmed): ' +
              [preferredDate, preferredTime].filter(Boolean).join(' '),
        ]
          .filter(Boolean)
          .join(' · '),
      }).catch(() => console.error('Notification update failed'))
    );
  return json({ success: true, confirmation, bookingRef }, result ? 201 : 200);
}
