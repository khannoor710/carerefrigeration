import { useState } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  UserRound,
  Check,
} from 'lucide-react';
import { admin, clock, technician, type BoardProps, type Technician, type Entry } from './jobs';
import { istInput, displayTime, minute } from '../dispatch';

export function Roster({
  team,
  entries,
  refresh,
}: {
  team: Technician[];
  entries: Entry[];
  refresh: () => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function change(t?: Technician) {
    setBusy(true);
    setError('');
    try {
      if (t) await admin('technicians/' + t.id, { active: !t.active });
      else {
        await admin('technicians', { name }, 'POST');
        setName('');
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel roster">
      <h2>Technician roster</h2>
      <p>Use a distinct name for each technician. Archived names stay on past jobs.</p>
      <form
        onSubmit={e => {
          e.preventDefault();
          void change();
        }}
      >
        <input
          aria-label="Technician name"
          maxLength={70}
          required
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Technician name"
        />
        <button disabled={busy || !name.trim()} className="btn">
          <Plus size={16} />
          Add technician
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {team.map(t => {
        const jobs = entries.filter(
          e => e.technicianId === t.id && !['Completed', 'Cancelled'].includes(e.status)
        );
        return (
          <div className="crew" key={t.id}>
            <UserRound size={19} />
            <strong>{t.name}</strong>
            <small>{t.active ? jobs.length + ' open' : 'Archived'}</small>
            <button disabled={busy} className="minor" onClick={() => change(t)}>
              {t.active ? 'Archive' : 'Restore'}
            </button>
          </div>
        );
      })}
    </section>
  );
}
export function Schedule({ team, entries, now, open }: BoardProps) {
  const today = istInput(now).slice(0, 10);
  const [day, setDay] = useState(today);
  const [worker, setWorker] = useState('');
  const [all, setAll] = useState(false);
  const changeDay = (by: number) => {
    setAll(false);
    setDay(new Date(Date.parse(day) + by * 86400000).toISOString().slice(0, 10));
  };
  const visits = entries
    .filter(
      e =>
        e.status === 'Scheduled' &&
        e.visitAt &&
        e.technicianId &&
        (!worker || e.technicianId === Number(worker)) &&
        (all ||
          istInput(e.visitAt).startsWith(day) ||
          istInput(e.visitAt + e.duration * minute - 1).startsWith(day))
    )
    .sort((a, b) => a.visitAt! - b.visitAt!);
  const pending = entries.filter(e => e.status === 'Scheduled' && (!e.visitAt || !e.technicianId));
  return (
    <>
      <section className="panel">
        <div className="toolbar">
          <div className="days">
            <button aria-label="Previous day" onClick={() => changeDay(-1)}>
              <ChevronLeft />
            </button>
            <input
              aria-label="Schedule date"
              type="date"
              value={day}
              onChange={e => {
                if (e.target.value) {
                  setDay(e.target.value);
                  setAll(false);
                }
              }}
            />
            <button aria-label="Next day" onClick={() => changeDay(1)}>
              <ChevronRight />
            </button>
          </div>
          <button
            className="minor"
            aria-pressed={day === today && !all}
            onClick={() => {
              setAll(false);
              setDay(today);
            }}
          >
            Today
          </button>
          <button className="minor" aria-pressed={all} onClick={() => setAll(true)}>
            All scheduled
          </button>
          <select
            aria-label="Filter technician"
            value={worker}
            onChange={e => setWorker(e.target.value)}
          >
            <option value="">All technicians</option>
            {team
              .filter(t => t.active)
              .map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </div>
        <div className="boardLabel">
          <CalendarDays size={17} />
          {all
            ? 'Scheduled visits'
            : new Date(day + 'T12:00:00+05:30').toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'Asia/Kolkata',
              })}{' '}
          · {visits.length} · IST
        </div>
        {visits.length === 0 && (
          <p className="blank">
            No visits in this view. Open an enquiry to assign a technician and confirm a time.
          </p>
        )}
        {visits.map(e => (
          <button className="visitRow" key={e.ref} onClick={() => open(e.ref)}>
            <span>
              <b>
                {all || !istInput(e.visitAt).startsWith(day)
                  ? displayTime(e.visitAt)
                  : clock(e.visitAt!)}
              </b>
              <small>
                Until {clock(e.visitAt! + e.duration * minute)}
                {istInput(e.visitAt).slice(0, 10) !==
                istInput(e.visitAt! + e.duration * minute).slice(0, 10)
                  ? ' next day'
                  : ''}{' '}
                · {e.duration} min
              </small>
            </span>
            <span>
              <strong>{e.name}</strong>
              <small>
                {e.appliance} · {e.locality || e.ref}
              </small>
            </span>
            <span className="person">
              <UserRound size={16} />
              {technician(team, e)}
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
      </section>
      {!!pending.length && (
        <section className="panel">
          <h3>Missing visit details</h3>
          {pending.map(e => (
            <button key={e.ref} className="minor" onClick={() => open(e.ref)}>
              {e.name} · {e.ref}
            </button>
          ))}
        </section>
      )}
    </>
  );
}
export function FollowUps({
  team,
  entries,
  now,
  open,
  save,
}: BoardProps & { save: (entry: Entry) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const list = entries.filter(e => e.followUpAt).sort((a, b) => a.followUpAt! - b.followUpAt!);
  const groups = [
    { title: 'Due now', items: list.filter(e => e.followUpAt! <= now) },
    { title: 'Upcoming', items: list.filter(e => e.followUpAt! > now) },
  ];
  async function change(e: Entry, snooze: boolean) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const followUpAt = snooze
        ? Math.ceil((Math.max(Date.now(), e.followUpAt!) + 60 * minute) / minute) * minute
        : null;
      const next = await admin<Entry>('enquiries/' + e.ref, { version: e.version, followUpAt });
      save(next);
      setMessage(
        followUpAt
          ? 'Moved to ' + displayTime(followUpAt) + ' IST.'
          : 'Follow-up completed for ' + e.ref + '.'
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="subtitle">
        Admin reminders in Mumbai time. Open a request to edit its reminder. No messages are sent.
      </p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {groups.map(({ title, items }, i) => (
        <section className="panel" key={title}>
          <div className={'boardLabel ' + (!i && items.length ? 'urgent' : '')}>
            <Bell size={17} />
            {title} · {items.length}
          </div>
          {!items.length && (
            <p className="blank">{i ? 'No upcoming follow-ups.' : 'You’re caught up.'}</p>
          )}
          {items.map(e => (
            <div className="followRow" key={e.ref}>
              <button className="followOpen" onClick={() => open(e.ref)}>
                <b className={!i ? 'urgent' : ''}>{displayTime(e.followUpAt)} IST</b>
                <strong>
                  {e.name} · {e.appliance}
                </strong>
                <span>{e.followUpNote || 'Follow up on this request'}</span>
                <small>
                  {technician(team, e)} · {e.ref}
                </small>
              </button>
              <div>
                <button className="minor" disabled={busy} onClick={() => change(e, true)}>
                  <Clock size={15} />
                  Snooze 1h
                </button>
                <button className="minor" disabled={busy} onClick={() => change(e, false)}>
                  <Check size={16} />
                  Done
                </button>
              </div>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
