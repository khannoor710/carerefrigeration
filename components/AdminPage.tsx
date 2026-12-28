import { CareDesk } from './CareDesk';
import Report from './Report';
import { useState, useEffect, useRef } from 'react';
import AdminLogin from './AdminLogin';
import AdminGalleryManager from './AdminGalleryManager';
import {
  RefreshCw,
  LogOut,
  Bell,
  Search,
  CalendarDays,
  ClipboardList,
  HeartHandshake,
  Inbox,
  Users,
  ChartColumn,
  Images,
} from 'lucide-react';
import './admin.css';
import { statuses, displayTime } from '../dispatch';
import { FollowUps, Roster, Schedule } from './JobBoards';
import { JobEditor } from './JobEditor';
import { ServiceHistory } from './ServiceHistory';
import { technician, type Entry, type Technician } from './jobs';
const tabs = [
  ['Enquiries', Inbox],
  ['Schedule', CalendarDays],
  ['Follow-ups', Bell],
  ['Technicians', Users],
  ['AMC', ClipboardList],
  ['Retention', HeartHandshake],
  ['Insights', ChartColumn],
  ['Gallery', Images],
] as const;
type Tab = (typeof tabs)[number][0];
export default function AdminPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [team, setTeam] = useState<Technician[]>([]);
  const [auth, setAuth] = useState<boolean | null>(null);
  const [view, setView] = useState<Tab>('Enquiries');
  const [filter, setFilter] = useState('');
  const [query, search] = useState('');
  const [selected, select] = useState('');
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const [revision, bump] = useState(0);
  const [notice, notify] = useState('');
  const dirty = useRef(false);
  const cycle = useRef(0);
  async function load(manual = false) {
    const token = ++cycle.current;
    try {
      const r = await fetch('/api/admin/enquiries');
      if (token !== cycle.current) return;
      if (r.status === 401) {
        setEntries([]);
        setTeam([]);
        setAuth(false);
        return;
      }
      if (!r.ok) throw Error();
      const people = await fetch('/api/admin/technicians');
      if (!people.ok) throw Error();
      const next: Entry[] = await r.json();
      let cursor = r.headers.get('X-Next-Page');
      while (cursor) {
        if (token !== cycle.current) return;
        const page = await fetch('/api/admin/enquiries?before=' + encodeURIComponent(cursor));
        if (!page.ok) throw Error();
        next.push(...(await page.json()));
        cursor = page.headers.get('X-Next-Page');
      }
      const workers = await people.json();
      if (token !== cycle.current) return;
      if (!dirty.current) {
        setEntries(next);
        setTeam(workers);
        if (manual) bump(x => x + 1);
      }
      setNow(Date.now());
      setAuth(true);
      setError('');
    } catch {
      if (token === cycle.current) setError('Cannot refresh records. Please retry.');
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!auth) return;
    const tick = () => {
      setNow(Date.now());
      if (!document.hidden) void load();
    };
    const timer = setInterval(tick, 30000);
    function guard(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', guard);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [auth]);
  function proceed() {
    if (dirty.current && !window.confirm('Discard unsaved changes to this request?')) return false;
    if (dirty.current) bump(x => x + 1);
    dirty.current = false;
    notify('');
    return true;
  }
  function navigate(to: Tab) {
    if (!proceed()) return;
    setView(to);
    void load();
    window.scrollTo(0, 0);
  }
  function open(ref: string) {
    if (!proceed()) return;
    setFilter('');
    search('');
    select(ref);
    setView('Enquiries');
    requestAnimationFrame(() => document.querySelector('.editor')?.scrollIntoView());
  }
  function save(next: Entry) {
    ++cycle.current;
    setEntries(rows => rows.map(e => (e.ref === next.ref ? next : e)));
    setNow(Date.now());
    if (view === 'Enquiries') {
      setFilter('');
      search('');
      select(next.ref);
      notify('Changes saved · ' + next.ref);
    }
  }
  async function logout() {
    if (!proceed()) return;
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
  if (auth === null)
    return (
      <div className="p-8">
        {error ? <button onClick={() => load()}>{error}</button> : 'Loading…'}
      </div>
    );
  if (!auth)
    return (
      <>
        <AdminLogin onLoginSuccess={() => load()} />
        {error && <p role="alert">{error}</p>}
      </>
    );
  const due = entries.filter(e => e.followUpAt && e.followUpAt <= now).length;
  const matches = entries.filter(
    e =>
      (!filter || e.status === filter) &&
      [e.ref, e.name, e.phone, e.email, e.appliance, e.issue, e.locality, technician(team, e)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const active = matches.find(e => e.ref === selected) || matches[0];
  const props = { entries, team, open, now };
  return (
    <div className="site workspace">
      <header>
        <div className="wrap bar">
          <a href="/" aria-label="Website">
            Care Refrigeration
          </a>
          <button
            className={due ? 'dueBadge' : ''}
            onClick={() => navigate('Follow-ups')}
            aria-live="polite"
          >
            <Bell size={17} />
            {due} due
          </button>
          <button onClick={logout}>
            <LogOut size={17} />
            Sign out
          </button>
        </div>
        <div className="wrap adminTabs">
          {tabs.map(([label, Icon]) => (
            <button key={label} aria-pressed={view === label} onClick={() => navigate(label)}>
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>
      </header>
      {error && (
        <p className="wrap" role="alert">
          {error}
        </p>
      )}
      {view === 'Insights' ? (
        <Report entries={entries} />
      ) : view === 'Gallery' ? (
        <AdminGalleryManager />
      ) : (
        <main className="wrap">
          <div className="heading">
            <h1>{view}</h1>
            <button
              onClick={() => {
                if (proceed()) void load(true);
              }}
            >
              <RefreshCw size={17} />
              Refresh
            </button>
          </div>
          {view === 'AMC' || view === 'Retention' ? (
            <CareDesk
              key={view + '-' + revision}
              view={view}
              entries={entries}
              open={open}
              now={now}
              revision={revision}
              dirty={value => {
                dirty.current = value;
              }}
            />
          ) : view === 'Technicians' ? (
            <Roster entries={entries} team={team} refresh={load} />
          ) : view === 'Schedule' ? (
            <Schedule {...props} />
          ) : view === 'Follow-ups' ? (
            <FollowUps {...props} save={save} />
          ) : (
            <>
              <div className="filters">
                {['', ...statuses].map(s => (
                  <button
                    key={s}
                    aria-pressed={filter === s}
                    onClick={() => {
                      if (proceed()) setFilter(s);
                    }}
                  >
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
                      placeholder="Customer, service or technician"
                      value={query}
                      onChange={e => {
                        if (proceed()) search(e.target.value);
                      }}
                    />
                  </label>
                  <div className="records">
                    {matches.map(e => (
                      <button
                        key={e.ref}
                        aria-pressed={active === e}
                        onClick={() => {
                          if (!proceed()) return;
                          select(e.ref);
                          if (innerWidth < 800)
                            requestAnimationFrame(() =>
                              document.querySelector('.editor')?.scrollIntoView()
                            );
                        }}
                      >
                        <span>{e.status}</span>
                        <strong>{e.name}</strong>
                        {e.appliance}
                        <small>
                          {e.ref} · {technician(team, e)}
                        </small>
                        {e.visitAt && e.status === 'Scheduled' && (
                          <small>Visit · {displayTime(e.visitAt)}</small>
                        )}
                        {e.followUpAt && (
                          <small className={e.followUpAt <= now ? 'urgent' : ''}>
                            {e.followUpAt <= now ? 'Due' : 'Follow up'} ·{' '}
                            {displayTime(e.followUpAt)}
                          </small>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
                {active ? (
                  <div className="jobPane">
                    <JobEditor
                      key={[active.ref, active.version, revision].join('-')}
                      entry={active}
                      team={team}
                      save={save}
                      dirty={value => {
                        dirty.current = value;
                        notify('');
                      }}
                      manage={() => navigate('Technicians')}
                    />
                    {notice && (
                      <p className="saved" role="status">
                        {notice}
                      </p>
                    )}
                    <ServiceHistory key={active.ref} {...props} entry={active} />
                  </div>
                ) : (
                  <p className="detail">
                    {entries.length
                      ? 'No matching enquiries.'
                      : 'New callback requests will appear here.'}
                  </p>
                )}
              </div>
            </>
          )}
        </main>
      )}
    </div>
  );
}
