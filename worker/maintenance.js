import { coverageLabel, serviceChange, check } from '../contractRules.js';
import { error, json } from './common.js';
import { all, first, audit, commit, revision } from './store.js';
import { reminderList, testReminder } from './reminders.js';

export async function maintenance(method, route, data, env) {
  const db = env.DB;
  if (method === 'GET' && route === 'maintenance') {
    const [contracts, visits, preferences, queue] = await Promise.all([
      all(db, 'SELECT * FROM contracts ORDER BY cancelled,ends'),
      all(db, 'SELECT * FROM contract_visits ORDER BY serviced DESC,sequence DESC'),
      all(db, 'SELECT * FROM contact_preferences'),
      reminderList(env),
    ]);
    return json({ contracts, visits, preferences, ...queue });
  }
  if (method === 'POST' && route === 'maintenance/test') return testReminder(env);
  const rev = await revision(db);
  const contact = ref => first(db, 'SELECT phone,email FROM enquiries WHERE ref=?', ref);
  if (method === 'PATCH' && /^maintenance\/preferences\/[^/]+$/.test(route)) {
    const ref = route.split('/')[2];
    const client = await contact(ref);
    check(client, 'Unknown enquiry.', 404);
    check(
      typeof data.enabled === 'boolean' && (!data.enabled || client.email),
      'An email address is required.'
    );
    const prev = await first(db, 'SELECT * FROM contact_preferences WHERE ref=?', ref);
    check((prev?.changed ?? 0) === data.changed, 'Preference changed. Refresh and try again.', 409);
    const at = Math.max(Date.now(), (prev?.changed || 0) + 1);
    await commit(db, rev, [
      [
        'INSERT INTO contact_preferences VALUES(?,?,?) ON CONFLICT(ref) DO UPDATE SET enabled=excluded.enabled,changed=excluded.changed',
        ref,
        Number(data.enabled),
        at,
      ],
      audit(ref, data.enabled ? 'Reminder email enabled' : 'Reminder email disabled'),
    ]);
    return json({ ok: true });
  }
  const get = 'SELECT * FROM contracts WHERE id=?';
  async function create(previous) {
    const ref = previous?.ref || data.ref;
    const customer = typeof ref === 'string' && (await contact(ref));
    check(customer, 'Choose an enquiry.');
    const label = coverageLabel(data, previous);
    const { plan, starts, ends, fee, visits, nextVisit } = data;
    check(
      !(await first(
        db,
        'SELECT 1 FROM contracts c JOIN enquiries e USING(ref) WHERE e.phone=? AND c.appliance=? COLLATE NOCASE AND cancelled=0 AND starts<=? AND ends>=?',
        customer.phone,
        label,
        ends,
        starts
      )),
      'Overlapping coverage for this phone and appliance.',
      409
    );
    const id = crypto.randomUUID();
    const queries = [
      [
        'INSERT INTO contracts(id,ref,plan,appliance,starts,ends,fee,visits,nextVisit) VALUES(?,?,?,?,?,?,?,?,?)',
        id,
        ref,
        plan,
        label,
        starts,
        ends,
        fee,
        visits,
        nextVisit,
      ],
    ];
    if (previous)
      queries.push([
        'UPDATE contracts SET renewedBy=?,version=version+1 WHERE id=?',
        id,
        previous.id,
      ]);
    queries.push(
      audit(
        ref,
        (previous ? 'Renewed' : 'Started') +
          ' ' +
          plan +
          ' AMC · ' +
          label +
          ' · ' +
          starts +
          ' – ' +
          ends
      ),
      [get, id]
    );
    return json(await commit(db, rev, queries));
  }
  if (method === 'POST' && route === 'maintenance/contracts') return create();
  if (method !== 'PATCH' || !/^maintenance\/contracts\/[^/]+$/.test(route))
    return error(404, 'Not found.');
  const id = route.split('/')[2];
  const contract = await first(db, get, id);
  check(contract && !contract.cancelled, 'Plan is missing or cancelled.', 404);
  check(contract.version === data.version, 'Plan changed elsewhere. Refresh before editing.', 409);
  const { action } = data;
  const { ref, appliance, renewedBy } = contract;
  if (action === 'renew') {
    check(!renewedBy, 'This plan has already been renewed.', 409);
    return create(contract);
  }
  const queries = [];
  let detail;
  if (action === 'cancel') {
    check(!renewedBy, 'Manage the renewal separately before cancelling this plan.', 409);
    queries.push(
      ['UPDATE contracts SET cancelled=1,version=version+1 WHERE id=?', id],
      ['UPDATE contracts SET renewedBy=NULL,version=version+1 WHERE renewedBy=?', id]
    );
    detail = 'Cancelled AMC';
  } else {
    const prior = await first(
      db,
      'SELECT max(serviced) AS last FROM contract_visits WHERE contractId=?',
      id
    );
    const change = serviceChange(contract, data, prior.last);
    detail = change.detail;
    if (action === 'visit')
      queries.push([
        'INSERT INTO contract_visits VALUES(?,?,?,?)',
        id,
        change.done,
        data.serviced,
        data.notes.trim(),
      ]);
    queries.push([
      'UPDATE contracts SET used=?,nextVisit=?,version=version+1 WHERE id=?',
      change.done,
      change.nextVisit,
      id,
    ]);
  }
  queries.push(audit(ref, detail + ' · ' + appliance), [get, id]);
  return json(await commit(db, rev, queries));
}
