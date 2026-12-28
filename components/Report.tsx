import { useEffect, useState } from 'react';
type Activity = { event: string; page: string; channel: string; total: number };
type Lead = {
  created: string;
  appliance: string;
  locality: string;
  status: string;
  amount: number | null;
  channel: string;
};
const money = (n: number) =>
  n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export default function Report({ entries }: { entries: Lead[] }) {
  const [stats, setStats] = useState<Activity[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch('/api/admin/activity')
      .then(r => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setStats)
      .catch(() => setError(true));
  }, []);
  const since = new Date(Date.now() + 19800000 - 29 * 86400000).toISOString().slice(0, 10);
  const leads = entries.filter(
    row => new Date(Date.parse(row.created) + 19800000).toISOString().slice(0, 10) >= since
  );
  const count = (event: string, channel?: string) =>
    stats
      .filter(row => row.event === event && (!channel || row.channel === channel))
      .reduce((sum, r) => sum + r.total, 0);
  const finished = leads.filter(r => r.status === 'Completed');
  const sources = [...new Set([...leads.map(x => x.channel), ...stats.map(x => x.channel)])];
  const ranking = (key: 'locality' | 'appliance') => {
    const totals = new Map<string, number>();
    for (const lead of leads) {
      const name = lead[key].trim().toLowerCase() || 'unspecified';
      totals.set(name, (totals.get(name) || 0) + 1);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  };
  return (
    <main className="wrap report">
      <h1>Enquiry performance</h1>
      <p>Last 30 days · Mumbai time · Requests grouped by date received</p>
      {error && <p role="alert">Click counts unavailable. Reload to try again.</p>}
      <div className="figures">
        {[
          ['Page views', count('view')],
          ['Call taps', count('call')],
          ['WhatsApp taps', count('whatsapp')],
          ['Google profile taps', count('maps')],
          ['Requests', leads.length],
          ['Completed', finished.length],
          [
            'Completion rate',
            leads.length ? Math.round((100 * finished.length) / leads.length) + '%' : '—',
          ],
          ['Recorded revenue', money(finished.reduce((s, e) => s + (e.amount || 0), 0))],
        ].map(([label, value]) => (
          <div key={label}>
            {label}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section>
        <h3>By traffic source</h3>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  'Source',
                  'Views',
                  'Call taps',
                  'WhatsApp taps',
                  'Requests',
                  'Completed',
                  'Revenue',
                ].map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sources.map(channel => {
                const jobs = finished.filter(e => e.channel === channel);
                return (
                  <tr key={channel}>
                    <td>{channel}</td>
                    <td>{count('view', channel)}</td>
                    <td>{count('call', channel)}</td>
                    <td>{count('whatsapp', channel)}</td>
                    <td>{leads.filter(e => e.channel === channel).length}</td>
                    <td>{jobs.length}</td>
                    <td>{money(jobs.reduce((s, e) => s + (e.amount || 0), 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <small>
          Click counts show interest. Jobs and revenue come from saved enquiries marked Completed.{' '}
          {finished.filter(e => e.amount === null).length} completed jobs have no recorded amount.
        </small>
      </section>
      <div className="pair">
        {(['appliance', 'locality'] as const).map(k => (
          <section key={k}>
            <h3>Top {k === 'appliance' ? 'services' : 'localities'}</h3>
            {!leads.length && <p>No requests yet.</p>}
            {ranking(k).map(([name, n]) => (
              <p key={name}>
                {name}
                <b>{n}</b>
              </p>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
