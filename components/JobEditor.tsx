import { useState } from 'react';
import { Phone, CalendarDays, Bell } from 'lucide-react';
import { admin, type Entry, type Technician } from './jobs';
import { durations, minute, statuses, istInput, fromIst } from '../dispatch';

export function JobEditor({
  entry,
  team,
  save,
  dirty,
  manage,
}: {
  entry: Entry;
  team: Technician[];
  save: (e: Entry) => void;
  dirty: (value: boolean) => void;
  manage: () => void;
}) {
  const [draft, setDraft] = useState(entry);
  const [error, setError] = useState('');

  const [busy, setBusy] = useState(false);
  const { status, technicianId, visitAt, duration, followUpAt, followUpNote, notes, amount } =
    draft;
  const change = (patch: Partial<Entry>) => {
    setDraft(current => ({ ...current, ...patch }));
    dirty(true);
    setError('');
  };
  const remind = (minutes: number) =>
    change({ followUpAt: Math.ceil(Date.now() / minute + minutes) * minute });
  async function update() {
    setBusy(true);
    setError('');
    try {
      const next = await admin<Entry>('enquiries/' + entry.ref, {
        version: entry.version,
        status,
        notes,
        amount,
        technicianId,
        visitAt,
        duration,
        followUpAt,
        followUpNote,
      });
      setDraft(next);
      dirty(false);
      save(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="detail editor"
      onSubmit={e => {
        e.preventDefault();
        void update();
      }}
    >
      <small>
        {entry.ref} ·{' '}
        {new Date(entry.created).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
      </small>
      <h2>{entry.name}</h2>
      <div className="jumpLinks">
        {[
          ['appointment', 'Appointment'],
          ['remind', 'Follow-up'],
          ['history', 'Service history'],
        ].map(([id, title]) => (
          <button
            key={id}
            type="button"
            onClick={() => document.getElementById('job-' + id)?.scrollIntoView()}
          >
            {title}
          </button>
        ))}
      </div>
      <a href={'tel:' + entry.phone}>
        <Phone size={16} />
        {entry.phone}
      </a>{' '}
      {entry.email && <a href={'mailto:' + entry.email}>{entry.email}</a>}
      <a
        target="_blank"
        rel="noreferrer"
        href={
          'https://wa.me/' +
          entry.phone.replace(/\D/g, '') +
          '?text=' +
          encodeURIComponent(
            'Hello, this is Care Refrigeration regarding your ' +
              entry.appliance +
              ' request ' +
              entry.ref +
              '. When would be a good time to call?'
          )
        }
      >
        WhatsApp customer
      </a>
      <h3>{entry.appliance}</h3>
      <small>
        {entry.locality || 'Area not provided'} · {entry.channel}
      </small>
      {(entry.preferredDate || entry.preferredTime) && (
        <p>
          Requested visit · {entry.preferredDate} {entry.preferredTime}
        </p>
      )}
      {!!entry.hasPhoto && (
        <a href={'/api/admin/enquiries/' + entry.ref + '/photo'} target="_blank" rel="noreferrer">
          View appliance photo
        </a>
      )}
      <p>{entry.issue}</p>
      <small>
        Business email · {entry.businessMail} &nbsp; Customer email · {entry.customerMail}
      </small>
      <fieldset disabled={busy}>
        <div className="editGrid">
          <label>
            Status
            <select
              value={status}
              onChange={e => {
                const next = e.target.value;
                change({
                  status: next,
                  ...(['New', 'Contacted'].includes(next) ? { visitAt: null } : {}),
                  ...(next === 'Cancelled' ? { followUpAt: null, followUpNote: '' } : {}),
                });
              }}
            >
              {statuses.map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Assigned technician
            <select
              required={status === 'Scheduled'}
              value={technicianId ?? ''}
              onChange={e => change({ technicianId: Number(e.target.value) || null })}
            >
              <option value="">Unassigned</option>
              {team
                .filter(t => t.active || t.id === technicianId)
                .map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {!t.active ? ' (archived)' : ''}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {!team.some(t => t.active) && (
          <button type="button" className="minor" onClick={manage}>
            Add your first technician
          </button>
        )}
        <h3 id="job-appointment">
          <CalendarDays size={18} />
          Appointment · IST
        </h3>
        {['Completed', 'Cancelled'].includes(status) ? (
          <small>
            {visitAt
              ? 'Visit recorded for ' + istInput(visitAt).replace('T', ' ')
              : 'No visit recorded.'}{' '}
            Reopen to schedule another time.
          </small>
        ) : (
          <>
            <small>
              Saving a visit reserves this technician’s time. Confirm the slot with the customer
              first.
            </small>
            <div className="editGrid">
              <label>
                Visit date and time
                <input
                  type="datetime-local"
                  required={status === 'Scheduled'}
                  value={visitAt ? istInput(visitAt) : ''}
                  onChange={e =>
                    change({
                      visitAt: fromIst(e.target.value),
                      status: e.target.value
                        ? 'Scheduled'
                        : status === 'Scheduled'
                          ? 'Contacted'
                          : status,
                    })
                  }
                />
              </label>
              <label>
                Duration
                <select
                  value={duration}
                  onChange={e => change({ duration: Number(e.target.value) })}
                >
                  {durations.map(n => (
                    <option value={n} key={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {visitAt && (
              <button
                type="button"
                className="minor"
                onClick={() => change({ visitAt: null, status: 'Contacted' })}
              >
                Clear appointment
              </button>
            )}
          </>
        )}
        <h3 id="job-remind">
          <Bell size={18} />
          Follow-up · IST
        </h3>
        {status === 'Cancelled' ? (
          <small>Cancelling a request also closes its reminder.</small>
        ) : (
          <>
            <small>Reminders appear in the admin panel. No messages are sent.</small>
            <div className="shortcuts">
              <button type="button" className="minor" onClick={() => remind(60)}>
                In 1 hour
              </button>
              <button type="button" className="minor" onClick={() => remind(1440)}>
                In 24 hours
              </button>
              {followUpAt && (
                <button
                  type="button"
                  className="minor"
                  onClick={() => change({ followUpAt: null, followUpNote: '' })}
                >
                  Close reminder
                </button>
              )}
            </div>
            <label>
              Remind me on
              <input
                type="datetime-local"
                value={followUpAt ? istInput(followUpAt) : ''}
                onChange={e => change({ followUpAt: fromIst(e.target.value) })}
              />
            </label>
            {followUpAt && (
              <label>
                Reminder note
                <input
                  maxLength={300}
                  value={followUpNote}
                  onChange={e => change({ followUpNote: e.target.value })}
                  placeholder="Confirm spare part availability"
                />
              </label>
            )}
          </>
        )}
        <label>
          Amount collected (₹)
          <input
            type="number"
            min="0"
            max="10000000"
            step="1"
            value={amount ?? ''}
            onChange={e =>
              change({ amount: e.target.value === '' ? null : Number(e.target.value) })
            }
          />
        </label>
        <label>
          Private notes
          <textarea
            rows={3}
            maxLength={3000}
            value={notes}
            onChange={e => change({ notes: e.target.value })}
            placeholder="Diagnosis, work carried out and next steps"
          />
        </label>
        <div className="saveRow">
          <button className="btn" type="submit">
            {busy ? 'Saving…' : 'Save changes'}
          </button>
          {error ? <span role="alert">{error}</span> : null}
        </div>
      </fieldset>
    </form>
  );
}
