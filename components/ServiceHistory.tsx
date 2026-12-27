import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { displayTime } from '../dispatch';
import { admin, technician, type BoardProps, type Entry } from './jobs';
type Log = { refs: string[]; events: { ref: string; at: number; detail: string }[] };
export function ServiceHistory({ entry, entries, open, team }: BoardProps & { entry: Entry }) {
  const [log, setLog] = useState<Log>();
  const [error, failed] = useState(false);
  const refs = entries
    .filter(e => e.phone === entry.phone)
    .map(e => e.ref + ':' + e.version)
    .join(',');
  useEffect(() => {
    let live = true;
    admin<Log>('enquiries/' + entry.ref + '/history')
      .then(result => {
        if (live) {
          setLog(result);
          failed(false);
        }
      })
      .catch(() => {
        if (live) failed(true);
      });
    return () => {
      live = false;
    };
  }, [entry.ref, refs]);
  const jobs = entries
    .filter(e => log?.refs.includes(e.ref))
    .sort(
      (a, b) =>
        (b.completedAt || b.visitAt || Date.parse(b.created)) -
        (a.completedAt || a.visitAt || Date.parse(a.created))
    );
  const done = jobs.filter(j => j.status === 'Completed');
  return (
    <section className="detail past" id="job-history">
      <h3>
        <History size={19} />
        Service history
      </h3>
      <small>Matched by {entry.phone}. Check names on shared numbers.</small>
      {error ? (
        <p role="alert">Refresh to load history.</p>
      ) : !log ? (
        <p>Loading history…</p>
      ) : (
        <>
          <div className="historyTotals">
            {jobs.length} {jobs.length === 1 ? 'request' : 'requests'} · {done.length} completed · ₹
            {done.reduce((sum, j) => sum + (j.amount || 0), 0).toLocaleString('en-IN')} collected on
            completed jobs
          </div>
          {jobs.map(j => (
            <details key={j.ref}>
              <summary>
                {j.appliance} · {j.status}
                {j.ref === entry.ref ? ' · Current' : ''}
                <small>
                  {j.name} · {displayTime(j.completedAt || j.visitAt || Date.parse(j.created))} IST
                </small>
              </summary>
              <small>
                {j.ref} · {technician(team, j)} {j.amount !== null ? ' · ₹' + j.amount : ''}
              </small>
              <p>{j.issue}</p>
              {j.notes && (
                <p>
                  <b>Private notes</b> · {j.notes}
                </p>
              )}
              {j.visitAt && <small>Visit · {displayTime(j.visitAt)} IST</small>}
              {j.completedAt && <small>Completed · {displayTime(j.completedAt)} IST</small>}
              {j.ref !== entry.ref && (
                <button className="minor" onClick={() => open(j.ref)}>
                  Open enquiry
                </button>
              )}
              {log.events
                .filter(e => e.ref === j.ref)
                .map((event, i) => (
                  <div className="change" key={i}>
                    <small>{displayTime(event.at)} IST</small>
                    {event.detail}
                  </div>
                ))}
              <div className="change">
                <small>{displayTime(Date.parse(j.created))} IST</small>Request received
              </div>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
