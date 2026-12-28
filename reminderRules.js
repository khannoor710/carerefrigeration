import { displayTime } from './dispatch.js';
import { day, localDay, prettyDate } from './maintenance.js';
export function buildSchedule(clients, contracts, now) {
  const items = [];
  const people = new Map(clients.map(c => [c.ref, c]));
  const covered = new Set(contracts.map(c => people.get(c.ref)?.phone));
  const latest = new Map();
  const openPhones = new Set(
    clients.filter(c => ['New', 'Contacted', 'Scheduled'].includes(c.status)).map(c => c.phone)
  );
  for (const client of clients) {
    if (
      client.status === 'Completed' &&
      client.completedAt &&
      (!latest.has(client.phone) || latest.get(client.phone).completedAt < client.completedAt)
    )
      latest.set(client.phone, client);
  }
  function add(person, key, kind, due, until, text) {
    if (!person || until <= now) return;
    // Only an admin can opt a specific contact in. Never interpolate free-form
    // enquiry text, internal notes, phone numbers or private visit details.
    items.push({
      key,
      ref: person.ref,
      kind,
      due,
      until,
      text:
        'Care Refrigeration · ' +
        text +
        ' Call +91 9819 124 194 to discuss your service. Reference ' +
        person.ref +
        '.',
      enabled: !!person.enabled && !!person.email,
    });
  }
  for (const p of clients) {
    if (p.status === 'Scheduled' && p.visitAt)
      add(
        p,
        'appointment/' + p.ref + '/' + p.visitAt,
        'Appointment',
        p.visitAt - day,
        p.visitAt,
        'Your home visit is scheduled for ' + displayTime(p.visitAt) + ' IST.'
      );
  }
  for (const p of latest.values()) {
    add(
      p,
      'feedback/' + p.ref + '/' + p.completedAt,
      'Service feedback',
      p.completedAt + 2 * day,
      p.completedAt + 9 * day,
      'How is your appliance working after the repair? You can leave feedback at https://share.google/QL9hjGHHUENfe5Vvp.'
    );
    if (!covered.has(p.phone) && !openPhones.has(p.phone)) {
      add(
        p,
        'return/' + p.ref + '/' + p.completedAt,
        'Service check-in',
        p.completedAt + 180 * day,
        p.completedAt + 210 * day,
        'It has been six months since your repair. Would you like to arrange a maintenance check?'
      );
    }
  }
  for (const c of contracts) {
    const p = people.get(c.ref);
    if (c.nextVisit) {
      const at = localDay(c.nextVisit);
      add(
        p,
        'visit/' + c.id + '/' + c.used + '/' + c.nextVisit,
        'AMC service',
        Math.max(at - 3 * day, localDay(c.starts)),
        Math.min(at + 7 * day, localDay(c.ends) + 14 * 3600000),
        'Your maintenance service is due on ' +
          prettyDate(c.nextVisit) +
          '. Please contact us to arrange a time.'
      );
    }
    if (!c.renewedBy) {
      const end = localDay(c.ends);
      const days = now >= end - 7 * day ? 7 : 30;
      add(
        p,
        'renew/' + c.id + '/' + c.ends + '/' + days,
        'AMC renewal',
        Math.max(localDay(c.starts), end - days * day),
        end + 14 * 3600000,
        'Your maintenance plan ends on ' +
          prettyDate(c.ends) +
          '. Contact us if you would like to renew.'
      );
    }
  }
  return items.sort((a, b) => a.due - b.due);
}
