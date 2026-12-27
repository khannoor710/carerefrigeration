import { randomUUID } from 'node:crypto';
import { plans, todayIST, afterDays } from './maintenance.js';
import { reminderService } from './reminders.js';

function validDate(value) {
  return (
    typeof value === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    afterDays(value, 0) === value
  );
}
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function setupContracts(app, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS contracts(
 id TEXT PRIMARY KEY, ref TEXT NOT NULL REFERENCES enquiries(ref), plan TEXT NOT NULL,
 appliance TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, fee INTEGER NOT NULL,
 visits INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,nextVisit TEXT NOT NULL,
 cancelled INTEGER NOT NULL DEFAULT 0,renewedBy TEXT REFERENCES contracts(id),
 version INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX IF NOT EXISTS contract_job ON contracts(ref);
 CREATE TABLE IF NOT EXISTS contract_visits(
 contractId TEXT REFERENCES contracts(id),sequence INTEGER NOT NULL,serviced TEXT NOT NULL,notes TEXT NOT NULL,
 PRIMARY KEY(contractId,sequence));
 CREATE TABLE IF NOT EXISTS contact_preferences(
 ref TEXT PRIMARY KEY REFERENCES enquiries(ref),enabled INTEGER NOT NULL, changed INTEGER NOT NULL);`);
  const reminders = reminderService(db);
  const current = db.prepare('SELECT * FROM contracts WHERE id=?');
  const activity = db.prepare('INSERT INTO job_events(ref,at,detail) VALUES(?,?,?)');
  const contact = db.prepare('SELECT ref,phone,email FROM enquiries WHERE ref=?');
  const root = '/api/admin/maintenance';
  function change(fn) {
    return (req, res) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn(req.body || {}, req.params);
        db.exec('COMMIT');
        res.json(result);
      } catch (e) {
        db.exec('ROLLBACK');
        if ([400, 404, 409].includes(e.status))
          return res.status(e.status).json({ error: e.message });
        throw e;
      }
    };
  }
  const live = c => c && !c.cancelled;
  function create(data, previous) {
    const { plan, appliance, starts, ends, fee, visits, nextVisit } = data;
    const ref = previous?.ref || data.ref;
    check(typeof ref === 'string' && contact.get(ref), 'Choose an enquiry.');
    check(
      typeof plan === 'string' &&
        Object.hasOwn(plans, plan) &&
        typeof appliance === 'string' &&
        appliance.trim().length &&
        appliance.length <= 90,
      'Choose the plan and covered appliance.'
    );
    check(
      Number.isInteger(fee) &&
        fee >= 0 &&
        fee <= 10000000 &&
        Number.isInteger(visits) &&
        visits >= 1 &&
        visits <= 24,
      'Check the price and visit allowance.'
    );
    check(
      validDate(starts) &&
        validDate(ends) &&
        ends > starts &&
        ends >= todayIST() &&
        ends <= afterDays(starts, 731),
      'Choose a valid coverage period ending today or later.'
    );
    check(
      validDate(nextVisit) && nextVisit >= starts && nextVisit <= ends,
      'Set a service date within the coverage period.'
    );
    if (previous) check(starts > previous.ends, 'Renewal must begin after existing coverage.');
    const label = appliance.trim().replace(/\s+/g, ' ');
    const duplicate = db
      .prepare(
        `SELECT 1 FROM contracts c JOIN enquiries e USING(ref)
 WHERE e.phone=? AND c.appliance=? COLLATE NOCASE AND cancelled=0 AND starts<=? AND ends>=?`
      )
      .get(contact.get(ref).phone, label, ends, starts);
    check(
      !duplicate,
      'Overlapping coverage for this phone and appliance. Use distinct appliance labels for separate units.',
      409
    );
    const id = randomUUID();
    db.prepare(
      'INSERT INTO contracts(id,ref,plan,appliance,starts,ends,fee,visits,nextVisit) VALUES(?,?,?,?,?,?,?,?,?)'
    ).run(id, ref, plan, label, starts, ends, fee, visits, nextVisit);
    if (previous)
      db.prepare('UPDATE contracts SET renewedBy=?,version=version+1 WHERE id=?').run(
        id,
        previous.id
      );
    activity.run(
      ref,
      Date.now(),
      (previous ? 'Renewed' : 'Started') +
        ' ' +
        plan +
        ' AMC · ' +
        label +
        ' · ' +
        starts +
        ' – ' +
        ends
    );
    return current.get(id);
  }
  app.get(root, (_req, res) =>
    res.json({
      contracts: db.prepare('SELECT * FROM contracts ORDER BY cancelled,ends').all(),
      visits: db
        .prepare('SELECT * FROM contract_visits ORDER BY serviced DESC,sequence DESC')
        .all(),
      preferences: db.prepare('SELECT * FROM contact_preferences').all(),
      ...reminders.list(),
    })
  );
  app.post(
    root + '/contracts',
    change(data => create(data))
  );
  app.patch(
    root + '/contracts/:id',
    change((data, { id }) => {
      const contract = current.get(id);
      check(live(contract), 'Plan is missing or cancelled.', 404);
      check(
        contract.version === data.version,
        'Plan changed elsewhere. Refresh before editing.',
        409
      );
      const { action } = data;
      const { ref, appliance, used, visits, starts, ends } = contract;
      if (action === 'renew') {
        check(!contract.renewedBy, 'This plan has already been renewed.', 409);
        return create(data, contract);
      }
      let detail;
      if (action === 'cancel') {
        check(
          !contract.renewedBy,
          'Manage the renewal separately before cancelling this plan.',
          409
        );
        db.prepare('UPDATE contracts SET cancelled=1,version=version+1 WHERE id=?').run(id);
        db.prepare('UPDATE contracts SET renewedBy=NULL,version=version+1 WHERE renewedBy=?').run(
          id
        );
        detail = 'Cancelled AMC';
      } else {
        check(used < visits, 'All included visits are logged.');
        const service = action === 'visit';
        check(service || action === 'reschedule', 'Unsupported plan action.');
        const last = db
          .prepare('SELECT max(serviced) AS last FROM contract_visits WHERE contractId=?')
          .get(id).last;
        const done = used + Number(service);
        const nextVisit = done >= visits ? '' : data.nextVisit;
        if (service) {
          check(
            validDate(data.serviced) &&
              data.serviced >= starts &&
              data.serviced <= (todayIST() < ends ? todayIST() : ends) &&
              (!last || data.serviced >= last),
            'Check the completed service date.'
          );
          check(
            typeof data.notes === 'string' && data.notes.trim() && data.notes.length <= 500,
            'Describe the completed service.'
          );
          db.prepare('INSERT INTO contract_visits VALUES(?,?,?,?)').run(
            id,
            done,
            data.serviced,
            data.notes.trim()
          );
          detail =
            'AMC visit ' + done + '/' + visits + ' · ' + data.serviced + ' · ' + data.notes.trim();
        } else detail = 'AMC service date moved to ' + nextVisit;
        check(
          done === visits ||
            (validDate(nextVisit) &&
              nextVisit >= starts &&
              nextVisit <= ends &&
              nextVisit >= (service ? data.serviced : last || starts)),
          'Choose a next service date within the plan, after the last visit.'
        );
        db.prepare('UPDATE contracts SET used=?,nextVisit=?,version=version+1 WHERE id=?').run(
          done,
          nextVisit,
          id
        );
      }
      activity.run(ref, Date.now(), detail + ' · ' + appliance);
      return current.get(id);
    })
  );
  app.patch(
    root + '/preferences/:ref',
    change((data, { ref }) => {
      const client = contact.get(ref);
      check(client, 'Unknown enquiry.', 404);
      check(
        typeof data.enabled === 'boolean' && (!data.enabled || client.email),
        'An email address is required.'
      );
      const prev = db.prepare('SELECT * FROM contact_preferences WHERE ref=?').get(ref);
      check(
        (prev?.changed ?? 0) === data.changed,
        'Preference changed. Refresh and try again.',
        409
      );
      const at = Math.max(Date.now(), (prev?.changed || 0) + 1);
      db.prepare(
        'INSERT INTO contact_preferences VALUES(?,?,?) ON CONFLICT(ref) DO UPDATE SET enabled=excluded.enabled,changed=excluded.changed'
      ).run(ref, Number(data.enabled), at);
      activity.run(ref, at, data.enabled ? 'Reminder email enabled' : 'Reminder email disabled');
      return { ok: true };
    })
  );
  app.post(root + '/test', async (_req, res) => {
    const status = await reminders.test();
    if (!status)
      return res
        .status(409)
        .json({ error: 'Test unavailable. Check staging mail settings or wait a minute.' });
    res.json({ status });
  });
  return reminders;
}
