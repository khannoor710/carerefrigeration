import { useRef, useState, useEffect, useCallback, type FormEvent } from 'react';
import { ClipboardPlus, ChevronRight, Mail, MessageCircle, X } from 'lucide-react';
import { admin, type Entry } from './jobs';
import {
  plans,
  afterDays,
  annualEnd,
  planState,
  prettyDate,
  suggestedVisit,
  todayIST,
  day,
} from '../maintenance';
import { displayTime } from '../dispatch';
import './care.css';

type Contract = {
  id: string;
  ref: string;
  plan: keyof typeof plans;
  appliance: string;
  fee: number;
  starts: string;
  ends: string;
  visits: number;
  used: number;
  nextVisit: string;
  cancelled: number;
  renewedBy: string | null;
  version: number;
};
type Action = 'new' | 'renew' | 'reschedule' | 'visit' | 'cancel';
type Editor = { action: Action; contract?: Contract };
type DeskData = {
  mode: string;
  lastTick?: number | null;
  contracts: Contract[];
  visits: { contractId: string; sequence: number; serviced: string; notes: string }[];
  preferences: { ref: string; enabled: number; changed: number }[];
  next: {
    key: string;
    ref: string;
    kind: string;
    due: number;
    until: number;
    text: string;
    enabled: boolean;
    emailStatus: string;
  }[];
  history: {
    ref: string;
    channel: string;
    kind: string;
    at: number;
    status: string;
    body: string;
  }[];
};
type Props = {
  view: 'AMC' | 'Retention';
  entries: Entry[];
  open: (ref: string) => void;
  now: number;
  revision: number;
  dirty: (v: boolean) => void;
};
const base = 'maintenance';
const money = (n: number) => '₹' + n.toLocaleString('en-IN');
const titles = {
  new: 'New contract',
  renew: 'Renew contract',
  reschedule: 'Change service date',
  visit: 'Log completed visit',
  cancel: 'Cancel contract',
};
function PlanForm({
  editor,
  entries,
  submit,
  close,
  busy,
}: {
  editor: Editor;
  entries: Entry[];
  submit: (body: object) => void;
  close: () => void;
  busy: boolean;
}) {
  const { action, contract: c } = editor;
  const creating = action === 'new' || action === 'renew';
  const today = todayIST();
  const [plan, setPlan] = useState<keyof typeof plans>(c?.plan || 'Basic');
  const [starts, setStart] = useState(
    creating && c ? [today, afterDays(c.ends, 1)].sort().pop()! : c?.starts || today
  );
  const [ends, setEnd] = useState(creating ? annualEnd(starts) : c!.ends);
  const [visits, setVisits] = useState(c?.visits || plans.Basic);
  const [ref, setRef] = useState(c?.ref || '');
  const customer = entries.find(e => e.ref === ref);
  const [serviced, setServiced] = useState(c && c.ends < today ? c.ends : today);
  const done = creating ? 0 : c!.used + Number(action === 'visit');
  const [custom, setCustom] = useState('');
  const suggestion =
    action === 'reschedule' ? c!.nextVisit : suggestedVisit(starts, ends, visits, done);
  const next = custom || (action === 'visit' && suggestion < serviced ? serviced : suggestion);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    submit({
      ref,
      action,
      version: c?.version,
      appliance: data.get('appliance'),
      plan,
      starts,
      ends,
      fee: Number(data.get('fee')),
      visits,
      serviced,
      notes: data.get('notes'),
      nextVisit: next,
    });
  }
  return (
    <form className="panel contractForm" onSubmit={save}>
      <div className="planTitle">
        <h2>{titles[action]}</h2>
        <button type="button" aria-label="Close form" onClick={close} disabled={busy}>
          <X size={21} />
        </button>
      </div>
      {c && (
        <p>
          {customer?.name} · {c.appliance} · {c.ref}
        </p>
      )}
      <fieldset disabled={busy}>
        {creating && (
          <>
            {!c && (
              <label>
                Customer enquiry
                <select required value={ref} onChange={e => setRef(e.target.value)}>
                  <option value="">Choose a request</option>
                  {entries.map(e => (
                    <option key={e.ref} value={e.ref}>
                      {e.name} · {e.phone} · {e.appliance} · {e.ref}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="pair">
              <label>
                Covered appliance
                <input
                  key={ref}
                  name="appliance"
                  maxLength={90}
                  required
                  placeholder="e.g. Living room AC"
                  defaultValue={
                    c?.appliance ||
                    (customer?.appliance === 'Annual maintenance plan' ? '' : customer?.appliance)
                  }
                />
              </label>
              <label>
                Plan
                <select
                  value={plan}
                  onChange={e => {
                    const key = e.target.value as keyof typeof plans;
                    setPlan(key);
                    setVisits(plans[key]);
                    setCustom('');
                  }}
                >
                  {Object.keys(plans).map(k => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Coverage starts
                <input
                  type="date"
                  required
                  value={starts}
                  onChange={e => {
                    const value = e.target.value;
                    if (value) {
                      setStart(value);
                      setEnd(annualEnd(value));
                      setCustom('');
                    }
                  }}
                />
              </label>
              <label>
                Coverage ends
                <input
                  type="date"
                  min={starts}
                  required
                  value={ends}
                  onChange={e => {
                    if (e.target.value) {
                      setEnd(e.target.value);
                      setCustom('');
                    }
                  }}
                />
              </label>
              <label>
                Contract fee (₹)
                <input
                  type="number"
                  name="fee"
                  required
                  min={0}
                  max={10000000}
                  step={1}
                  defaultValue={c?.fee}
                  placeholder="Enter agreed fee"
                />
              </label>
              <label>
                Included visits
                <input
                  type="number"
                  value={visits || ''}
                  min={1}
                  max={24}
                  required
                  onChange={e => {
                    setVisits(Number(e.target.value));
                    setCustom('');
                  }}
                />
              </label>
            </div>
          </>
        )}
        {action === 'visit' && (
          <>
            <label>
              Service date
              <input
                type="date"
                value={serviced}
                min={starts}
                max={ends < today ? ends : today}
                required
                onChange={e => setServiced(e.target.value)}
              />
            </label>
            <label>
              Work completed
              <textarea
                required
                rows={2}
                name="notes"
                maxLength={500}
                placeholder="Parts, service and outcome"
              />
            </label>
          </>
        )}
        {action === 'cancel' ? (
          <p>
            End coverage and stop pending plan reminders? Previous visit records will remain
            available.
          </p>
        ) : (
          done < visits && (
            <label>
              Next service due
              <input
                type="date"
                required
                value={next}
                min={action === 'visit' ? serviced : starts}
                max={ends}
                onChange={e => setCustom(e.target.value)}
              />
              <small>A due date is a reminder. Arrange the confirmed visit in Enquiries.</small>
            </label>
          )
        )}
        <div className="shortcuts">
          <button className="btn" type="submit">
            {busy ? 'Saving…' : action === 'new' ? 'Save contract' : titles[action]}
          </button>
          <button type="button" className="minor" onClick={close}>
            Go back
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function Score({ values }: { values: [string, number | string][] }) {
  return (
    <div className="figures">
      {values.map(([k, v]) => (
        <div key={k}>
          {k}
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}

export function CareDesk({ view, entries, open, now, revision, dirty }: Props) {
  const [data, setData] = useState<DeskData>();
  const [editor, edit] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, say] = useState('');
  const [query, search] = useState('');
  const [scope, filter] = useState('All');
  const [tab, switchTab] = useState('Customers');
  const cycle = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++cycle.current;
    const warning = 'Could not refresh maintenance records. Please retry.';
    try {
      const result = await admin<DeskData>(base);
      if (id === cycle.current) {
        setData(result);
        setError(e => (e === warning ? '' : e));
      }
    } catch {
      if (id === cycle.current) setError(warning);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh, now, revision]);
  function setForm(state?: Editor) {
    edit(state);
    dirty(!!state);
    setError('');
    say('');
    if (state) window.scrollTo(0, 0);
  }
  async function change(path: string, body: object, post: boolean, success: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    say('');
    try {
      const result = await admin<{ status?: string }>(base + path, body, post ? 'POST' : 'PATCH');
      setForm();
      say(result.status ? 'Test email · ' + result.status : success);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <p>{error || 'Loading…'}</p>;
  const { contracts, visits, next, history, preferences } = data;
  const people = new Map(entries.map(e => [e.ref, e]));
  const today = todayIST(now);
  const active = contracts.filter(c => !c.cancelled && c.starts <= today && c.ends >= today);
  const expiring = active.filter(c => !c.renewedBy && c.ends <= afterDays(today, 30));
  const due = active.filter(c => c.nextVisit && c.nextVisit <= today);
  const match = (ref: string, extra = '') => {
    const e = people.get(ref);
    return [e?.name, e?.phone, ref, extra]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  };
  const alert = (
    <>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <p role="status" className="saved">
          {notice}
        </p>
      )}
    </>
  );
  const lookup = (
    <label className="lookup">
      <input
        type="search"
        aria-label="Find customer"
        placeholder="Name, mobile or reference"
        value={query}
        onChange={e => search(e.target.value)}
      />
    </label>
  );
  if (view === 'AMC') {
    const shown = contracts.filter(
      c =>
        match(c.ref, c.appliance) &&
        (scope === 'All' ||
          (scope === 'Service due'
            ? due.includes(c)
            : scope === 'Active'
              ? active.includes(c)
              : planState(c, today) === scope))
    );
    return (
      <div className="careDesk">
        {editor ? (
          <>
            <PlanForm
              editor={editor}
              busy={busy}
              entries={entries}
              close={() => setForm()}
              submit={body =>
                change(
                  '/contracts' + (editor.contract ? '/' + editor.contract.id : ''),
                  body,
                  !editor.contract,
                  'Contract updated.'
                )
              }
            />
            {alert}
          </>
        ) : (
          <>
            <div className="planTitle">
              <p>Annual maintenance contracts · Mumbai dates</p>
              <button
                className="btn"
                disabled={!entries.length}
                onClick={() => setForm({ action: 'new' })}
              >
                <ClipboardPlus size={17} />
                New contract
              </button>
            </div>
            <Score
              values={[
                ['Active plans', active.length],
                ['Service due', due.length],
                ['Renew in 30 days', expiring.length],
                ['Active contract value', money(active.reduce((s, c) => s + c.fee, 0))],
              ]}
            />
            {alert}
            <div className="toolbar">
              {lookup}
              <select
                aria-label="Contract status"
                value={scope}
                onChange={e => filter(e.target.value)}
              >
                {[
                  'All',
                  'Active',
                  'Service due',
                  'Renew soon',
                  'Upcoming',
                  'Expired',
                  'Renewed',
                  'Cancelled',
                ].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            {!shown.length && (
              <div className="panel emptyCare">
                <h3>
                  {contracts.length ? 'No matching contracts' : 'Manage your first annual plan'}
                </h3>
                <p>
                  {entries.length
                    ? 'Choose New contract and select the customer’s enquiry to start tracking visits and renewals.'
                    : 'Save a customer enquiry to create an annual plan.'}
                </p>
              </div>
            )}
            {shown.map(c => {
              const state = planState(c, today);
              const person = people.get(c.ref);
              return (
                <section className="panel contractCard" key={c.id}>
                  <div className="planTitle">
                    <h3>
                      {person?.name} · {c.appliance}
                    </h3>
                    <b className={'tag ' + (expiring.includes(c) ? 'soon' : '')}>{state}</b>
                  </div>
                  <p>
                    {c.plan} · {money(c.fee)} · {prettyDate(c.starts)} – {prettyDate(c.ends)}
                  </p>
                  <div className="visitBalance">
                    <progress value={c.used} max={c.visits} />
                    <span>
                      {c.used} of {c.visits} visits used
                    </span>
                  </div>
                  {c.nextVisit && !c.cancelled && (
                    <p className={due.includes(c) ? 'urgent' : ''}>
                      Service due · {prettyDate(c.nextVisit)}
                    </p>
                  )}
                  <div className="shortcuts">
                    {active.includes(c) && c.used < c.visits && (
                      <>
                        <button
                          className="minor"
                          onClick={() => setForm({ action: 'visit', contract: c })}
                        >
                          Log visit
                        </button>
                        <button
                          className="minor"
                          onClick={() => setForm({ action: 'reschedule', contract: c })}
                        >
                          Change date
                        </button>
                      </>
                    )}
                    {!c.cancelled && !c.renewedBy && (
                      <button
                        className="minor"
                        onClick={() => setForm({ action: 'renew', contract: c })}
                      >
                        Renew
                      </button>
                    )}
                    <button className="minor" onClick={() => open(c.ref)}>
                      Enquiry <ChevronRight size={15} />
                    </button>
                    {!c.cancelled && !c.renewedBy && (
                      <button
                        className="linkButton"
                        onClick={() => setForm({ action: 'cancel', contract: c })}
                      >
                        Cancel plan
                      </button>
                    )}
                  </div>
                  {!!c.used && (
                    <details>
                      <summary>Visit records</summary>
                      {visits
                        .filter(v => v.contractId === c.id)
                        .map(v => (
                          <p key={v.sequence}>
                            {prettyDate(v.serviced)} · {v.notes}
                          </p>
                        ))}
                    </details>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>
    );
  }
  const customers = new Map<string, Entry[]>();
  for (const e of entries) {
    const rows = customers.get(e.phone) || [];
    rows.push(e);
    customers.set(e.phone, rows);
  }
  const planned = new Set(contracts.filter(c => !c.cancelled && c.ends >= today).map(c => c.ref));
  const groups = Array.from(customers.values())
    .map(rows => {
      const done = rows.filter(e => e.status === 'Completed');
      const last = Math.max(0, ...done.map(e => e.completedAt || 0));
      const covered = active.some(c => rows.some(e => e.ref === c.ref));
      const due =
        !!last &&
        now - last >= 180 * day &&
        !rows.some(e => planned.has(e.ref)) &&
        !rows.some(e => ['New', 'Contacted', 'Scheduled'].includes(e.status));
      return { rows, done, last, covered, due };
    })
    .sort((a, b) => Number(b.due) - Number(a.due) || b.last - a.last);
  const shown = groups.filter(
    g =>
      g.rows.some(e => match(e.ref)) &&
      (scope === 'All' ||
        (scope === 'Repeat' ? g.done.length > 1 : scope === 'Check-in due' ? g.due : g.covered))
  );
  return (
    <div className="careDesk">
      <div className="planTitle">
        <p>By mobile number · Verify the contact before enabling email.</p>
        <div className="deliveryModes">
          <span>
            <Mail size={15} />
            {data.mode}
          </span>
          <span>
            <MessageCircle size={15} />
            WhatsApp preview
          </span>
        </div>
      </div>
      <Score
        values={[
          ['Customers', groups.length],
          ['Repeat customers', groups.filter(g => g.done.length > 1).length],
          ['Check-in due', groups.filter(g => g.due).length],
          ['Upcoming reminders', next.filter(n => n.due > now).length],
        ]}
      />
      {data.lastTick !== undefined && (
        <p className="subtitle">
          {data.lastTick
            ? 'Last automatic reminder check · ' + displayTime(data.lastTick) + ' IST'
            : 'Waiting for the first automatic reminder check.'}
        </p>
      )}
      <div className="filters">
        {['Customers', 'Reminder queue', 'Activity'].map(label => (
          <button
            key={label}
            aria-pressed={tab === label}
            onClick={() => {
              switchTab(label);
              search('');
              say('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {alert}
      <div className="toolbar">
        {lookup}
        {tab === 'Customers' ? (
          <select
            aria-label="Customer segment"
            value={scope}
            onChange={e => filter(e.target.value)}
          >
            {['All', 'Repeat', 'Check-in due', 'Active AMC'].map(s => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          data.mode === 'Test inbox' && (
            <button disabled={busy} className="minor" onClick={() => change('/test', {}, true, '')}>
              Send test to staging inbox
            </button>
          )
        )}
      </div>
      {tab === 'Customers' ? (
        <>
          {!shown.length && <p className="panel">No matching customers.</p>}
          {shown.map(({ rows, done, last, covered, due }) => (
            <section className="panel" key={rows[0].phone}>
              <div className="planTitle">
                <h3>
                  {rows[0].name} · {rows[0].phone}
                </h3>
                <b className="tag">
                  {covered
                    ? 'Active AMC'
                    : due
                      ? 'Check-in due'
                      : done.length > 1
                        ? 'Repeat customer'
                        : done.length
                          ? 'Serviced'
                          : 'Enquiry'}
                </b>
              </div>
              <p>
                {done.length} completed · {money(done.reduce((s, e) => s + (e.amount || 0), 0))}{' '}
                collected {last ? ' · Last completed ' + prettyDate(todayIST(last)) : ''}
              </p>
              {rows.map(row => {
                const pref = preferences.find(p => p.ref === row.ref);
                return (
                  <div className="contactPreference" key={row.ref}>
                    <button className="linkButton" onClick={() => open(row.ref)}>
                      {row.name} · {row.appliance}
                      <small>
                        {row.ref} · {row.status}
                      </small>
                    </button>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!pref?.enabled}
                        disabled={busy || !row.email || data.mode !== 'Test inbox'}
                        onChange={e =>
                          change(
                            '/preferences/' + row.ref,
                            { enabled: e.target.checked, changed: pref?.changed || 0 },
                            false,
                            'Reminder preference saved.'
                          )
                        }
                      />
                      {row.email ? 'Email reminders' : 'No email on file'}
                    </label>
                  </div>
                );
              })}
              <small>
                {data.mode === 'Test inbox'
                  ? 'Enable only with permission. Staging routes all emails to the test inbox.'
                  : 'Reminder previews only. No customer reminders will be sent.'}
              </small>
            </section>
          ))}
        </>
      ) : tab === 'Reminder queue' ? (
        <>
          <p className="subtitle">
            Appointments 24 hours before · service feedback after 2 days · check-in after 180 days ·
            AMC service 3 days before · renewal 30 and 7 days before.
          </p>
          {!next.some(n => match(n.ref)) && (
            <p className="panel">
              Nothing scheduled. Confirm an appointment, complete a repair or add a maintenance
              plan.
            </p>
          )}
          {next
            .filter(n => match(n.ref))
            .map(item => (
              <section className="panel" key={item.key}>
                <div className="planTitle">
                  <h3>
                    {item.kind} · {people.get(item.ref)?.name}
                  </h3>
                  <b className="tag">Email · {item.emailStatus}</b>
                </div>
                <p>
                  {displayTime(item.due)} IST · {item.ref}
                </p>
                <details>
                  <summary>WhatsApp preview</summary>
                  <p>{item.text}</p>
                  <small>Preview only. No WhatsApp message will be sent.</small>
                </details>
              </section>
            ))}
        </>
      ) : (
        <>
          <p className="subtitle">
            Latest 100 events. Accepted means the email provider accepted the request. WhatsApp
            previews stay here.
          </p>
          {!history.some(h => match(h.ref)) && <p className="panel">No activity yet.</p>}
          {history
            .filter(h => match(h.ref))
            .map((h, i) => (
              <details key={i} className="panel">
                <summary>
                  {h.channel} · {h.kind} · {h.status}
                  <small>
                    {h.ref} · {displayTime(h.at)} IST
                  </small>
                </summary>
                <p>{h.body}</p>
              </details>
            ))}
        </>
      )}
    </div>
  );
}
