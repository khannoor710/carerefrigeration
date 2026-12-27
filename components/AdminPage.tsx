import Report from './Report';
import { useState, useEffect } from 'react';
import AdminLogin from './AdminLogin';
import AdminGalleryManager from './AdminGalleryManager';
import { RefreshCw, LogOut, Phone, Search } from 'lucide-react';
import './admin.css';
type Entry = {
  locality: string;
  preferredDate: string;
  preferredTime: string;
  channel: string;
  amount: number | null;
  hasPhoto: number;
  ref: string;
  name: string;
  email: string;
  phone: string;
  appliance: string;
  issue: string;
  notes: string;
  status: string;
  created: string;
  version: number;
  businessMail: string;
  customerMail: string;
};
const statuses = ['New', 'Contacted', 'Scheduled', 'Completed', 'Cancelled'];
function Editor({ entry, save }: { entry: Entry; save: (next: Entry) => void }) {
  const [amount, changeAmount] = useState(entry.amount?.toString() || '');
  const [status, setStatus] = useState(entry.status);
  const [notes, setNotes] = useState(entry.notes);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function update() {
    setBusy(true);
    try {
      const response = await fetch('/api/admin/enquiries/' + entry.ref, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          notes,
          amount: amount === '' ? null : Number(amount),
          version: entry.version,
        }),
      });
      if (response.status === 401) return location.reload();
      if (!response.ok)
        throw Error(
          response.status === 409 ? 'Changed elsewhere. Refresh first.' : 'Save failed. Try again.'
        );
      save(await response.json());
      setMessage('Changes saved');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="detail">
      <small>
        {entry.ref} ·{' '}
        {new Date(entry.created).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
      </small>
      <h2>{entry.name}</h2>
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
      <label>
        Status
        <select
          value={status}
          onChange={e => {
            setStatus(e.target.value);
            setMessage('');
          }}
        >
          {statuses.map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Amount collected (₹)
        <input
          type="number"
          min="0"
          max="10000000"
          step="1"
          value={amount}
          onChange={e => {
            changeAmount(e.target.value);
            setMessage('');
          }}
        />
      </label>
      <label>
        Private notes
        <textarea
          rows={4}
          maxLength={3000}
          placeholder="Add follow-up details or visit time"
          value={notes}
          onChange={e => {
            setNotes(e.target.value);
            setMessage('');
          }}
        />
      </label>
      <button className="btn" disabled={busy} onClick={update}>
        Save changes
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
export default function AdminPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [auth, setAuth] = useState<boolean | null>(null);
  const [report, showReport] = useState(false);
  const [gallery, showGallery] = useState(false);
  const [filter, setFilter] = useState('');
  const [query, search] = useState('');
  const [selected, select] = useState('');
  const [revision, bump] = useState(0);
  const [error, setError] = useState('');
  async function load() {
    try {
      const r = await fetch('/api/admin/enquiries');
      if (r.status === 401) {
        setEntries([]);
        setAuth(false);
        return;
      }
      if (!r.ok) throw Error();
      setEntries(await r.json());
      bump(v => v + 1);
      setAuth(true);
      setError('');
    } catch {
      setError('Cannot load enquiries. Please refresh.');
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!auth) return;
    const timer = setInterval(async () => {
      try {
        if ((await fetch('/api/admin/session')).status === 401) location.reload();
      } catch {
        /* Retry on the next session check. */
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [auth]);
  async function logout() {
    try {
      const response = await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (response.ok || response.status === 401) return location.reload();
    } catch {
      /* Show the retry message below. */
    }
    setError('Could not sign out. Please retry.');
  }
  if (auth === null) return <p className="p-8">{error || 'Loading…'}</p>;
  if (!auth) return <AdminLogin onLoginSuccess={load} />;
  const matches = entries.filter(
    e =>
      (!filter || e.status === filter) &&
      [e.ref, e.name, e.phone, e.email, e.appliance, e.issue, e.locality]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const active = matches.find(e => e.ref === selected) || matches[0];
  return (
    <div className="site workspace">
      <header>
        <div className="wrap bar">
          <a href="/" aria-label="Website">
            Care Refrigeration
          </a>
          <button
            onClick={() => {
              showGallery(false);
              showReport(!report);
              if (!report) void load();
            }}
          >
            {report ? 'Enquiries' : 'Insights'}
          </button>
          <button
            onClick={() => {
              showReport(false);
              showGallery(!gallery);
            }}
          >
            {gallery ? 'Enquiries' : 'Gallery'}
          </button>
          <button onClick={logout}>
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      {report ? (
        <Report entries={entries} />
      ) : gallery ? (
        <AdminGalleryManager />
      ) : (
        <main className="wrap">
          <div className="heading">
            <h1>Enquiries</h1>
            <button onClick={load}>
              <RefreshCw size={17} />
              Refresh
            </button>
          </div>
          <div className="filters">
            {['', ...statuses].map(s => (
              <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
                {s || 'All'} · {entries.filter(e => !s || e.status === s).length}
              </button>
            ))}
          </div>
          <div className="inbox">
            <div>
              <label className="lookup">
                <Search size={19} />
                <input
                  type="search"
                  placeholder="Search enquiries"
                  value={query}
                  onChange={e => search(e.target.value)}
                />
              </label>
              <div className="records">
                {matches.map(e => (
                  <button
                    key={e.ref}
                    aria-pressed={active === e}
                    onClick={() => {
                      select(e.ref);
                      if (innerWidth < 800) document.querySelector('.detail')?.scrollIntoView();
                    }}
                  >
                    <span>{e.status}</span>
                    <strong>{e.name}</strong>
                    {e.appliance}
                    <small>{e.ref}</small>
                  </button>
                ))}
              </div>
            </div>
            {active ? (
              <Editor
                key={active.ref + revision}
                entry={active}
                save={next => setEntries(old => old.map(e => (e.ref === next.ref ? next : e)))}
              />
            ) : (
              <p className="detail">
                {entries.length
                  ? 'No matching enquiries.'
                  : 'New callback requests will appear here.'}
              </p>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
