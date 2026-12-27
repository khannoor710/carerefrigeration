import { channels, pages } from '../config/catalog.js';
import { error, limited } from './common.js';
import { todayIST } from '../maintenance.js';

export async function track(request, db, { event, channel, page }) {
  if (
    !['view', 'call', 'whatsapp', 'maps'].includes(event) ||
    !channels.includes(channel) ||
    !['home', ...pages.map(p => p.slug)].includes(page)
  )
    return error(400, 'Unknown event.');
  if (await limited(request, db, 'activity', 120)) return error(429, 'Please retry later.');
  await db
    .prepare(
      "INSERT INTO activity VALUES(date('now','+330 minutes'),?,?,?,1) ON CONFLICT(day,event,channel,page) DO UPDATE SET total=total+1"
    )
    .bind(event, channel, page)
    .run();
  return new Response(null, { status: 204 });
}

// Accept only bounded JPEGs produced by the form. Strip metadata segments before storage.
function jpeg(photo) {
  if (
    typeof photo !== 'string' ||
    photo.length > 190000 ||
    !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(photo)
  )
    throw Error();
  const raw = Uint8Array.from(atob(photo.split(',')[1]), v => v.charCodeAt(0));
  if (raw[0] !== 255 || raw[1] !== 216 || raw.at(-2) !== 255 || raw.at(-1) !== 217) throw Error();
  const view = new DataView(raw.buffer),
    out = new Uint8Array(raw.length);
  out.set(raw.subarray(0, 2));
  let write = 2,
    valid = false;
  for (let i = 2; i < raw.length - 4;) {
    if (raw[i] !== 255) throw Error();
    const type = raw[i + 1],
      len = view.getUint16(i + 2);
    if (len < 2 || i + len + 2 > raw.length) throw Error();
    if (type === 0xc0 || type === 0xc2) {
      const h = view.getUint16(i + 5),
        w = view.getUint16(i + 7);
      if (len < 8 || !w || !h || w * h > 1000000 || valid) throw Error();
      valid = true;
    }
    if (type === 0xda && valid) {
      out.set(raw.subarray(i), write);
      return out.slice(0, write + raw.length - i).buffer;
    }
    if (type < 0xe0 || (type > 0xef && type !== 0xfe)) {
      out.set(raw.subarray(i, i + len + 2), write);
      write += len + 2;
    }
    i += len + 2;
  }
  throw Error();
}
export function extras({ locality = '', preferredDate = '', preferredTime = '', channel, photo }) {
  if (
    typeof locality !== 'string' ||
    locality.length > 70 ||
    /[\r\n]/.test(locality) ||
    typeof preferredDate !== 'string' ||
    (preferredDate &&
      (!/^\d{4}-\d\d-\d\d$/.test(preferredDate) ||
        preferredDate < todayIST() ||
        new Date(preferredDate).toISOString().slice(0, 10) !== preferredDate)) ||
    !['', 'Morning', 'Afternoon', 'Evening'].includes(preferredTime)
  )
    throw Error();
  return {
    locality: locality.trim(),
    preferredDate,
    preferredTime,
    channel: channels.includes(channel) ? channel : channels[0],
    photo: photo ? jpeg(photo) : null,
  };
}
