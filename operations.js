import { statuses, durations, minute, displayTime } from './dispatch.js';

class Problem extends Error {
  constructor(message, code = 400) {
    super(message);
    this.code = code;
  }
}
const nameOf = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
const optionalDate = value =>
  value === null ||
  (Number.isSafeInteger(value) &&
    value > 0 &&
    value % minute === 0 &&
    value < Date.UTC(2100, 0, 1));
const active = status => !['Completed', 'Cancelled'].includes(status);
const columns = `ref,created,name,phone,email,appliance,issue,status,notes,version,businessMail,customerMail,
 locality,preferredDate,preferredTime,channel,amount,photo IS NOT NULL AS hasPhoto,
 technicianId,visitAt,duration,followUpAt,followUpNote,completedAt`;

export function setupOperations(app, db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS technicians(id INTEGER PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,active INTEGER NOT NULL DEFAULT 1)'
  );
  const existing = new Set(
    db
      .prepare('PRAGMA table_info(enquiries)')
      .all()
      .map(row => row.name)
  );
  for (const [key, type] of Object.entries({
    technicianId: 'INTEGER REFERENCES technicians(id)',
    visitAt: 'INTEGER',
    duration: 'INTEGER NOT NULL DEFAULT 60',
    followUpAt: 'INTEGER',
    followUpNote: "TEXT NOT NULL DEFAULT ''",
    completedAt: 'INTEGER',
  })) {
    if (!existing.has(key)) db.exec('ALTER TABLE enquiries ADD COLUMN ' + key + ' ' + type);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS job_events(id INTEGER PRIMARY KEY, ref TEXT NOT NULL REFERENCES enquiries(ref), at INTEGER NOT NULL, detail TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS job_events_ref ON job_events(ref);
 CREATE INDEX IF NOT EXISTS visit_slots ON enquiries(technicianId,visitAt) WHERE status='Scheduled';
 CREATE INDEX IF NOT EXISTS service_phone ON enquiries(phone);`);
  const team = db.prepare('SELECT * FROM technicians ORDER BY active DESC,name');
  const tech = db.prepare('SELECT * FROM technicians WHERE id=?');
  const get = db.prepare('SELECT ' + columns + ' FROM enquiries WHERE ref=?');
  const book = db.prepare(
    `UPDATE enquiries SET status=?,notes=?,amount=?,technicianId=?,visitAt=?,duration=?,followUpAt=?,followUpNote=?,completedAt=?,version=version+1 WHERE ref=? AND version=?`
  );
  const record = db.prepare('INSERT INTO job_events(ref,at,detail) VALUES(?,?,?)');
  // Hold the write lock across availability check, version check, change and audit trail.
  function write(fn) {
    return (req, res) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const output = fn(req);
        db.exec('COMMIT');
        res.json(output);
      } catch (err) {
        db.exec('ROLLBACK');
        if (err instanceof Problem) return res.status(err.code).json({ error: err.message });
        throw err;
      }
    };
  }
  app.get('/api/admin/technicians', (_req, res) => res.json(team.all()));
  app.post(
    '/api/admin/technicians',
    write(req => {
      const name = nameOf(req.body?.name);
      if (!name || name.length > 70)
        throw new Problem('Enter a technician name up to 70 characters.');
      if (db.prepare('SELECT 1 FROM technicians WHERE name=?').get(name))
        throw new Problem(
          'That name already exists. Use a distinct name or restore the technician.',
          409
        );
      const id = db.prepare('INSERT INTO technicians(name) VALUES(?)').run(name).lastInsertRowid;
      return tech.get(id);
    })
  );
  app.patch(
    '/api/admin/technicians/:id',
    write(req => {
      const member = tech.get(req.params.id);
      if (!member) throw new Problem('Technician not found.', 404);
      if (typeof req.body?.active !== 'boolean')
        throw new Problem('Choose an availability status.');
      if (
        !req.body.active &&
        db
          .prepare(
            "SELECT 1 FROM enquiries WHERE technicianId=? AND status NOT IN ('Completed','Cancelled')"
          )
          .get(member.id)
      )
        throw new Problem(
          'Reassign or close open enquiries before archiving this technician.',
          409
        );
      db.prepare('UPDATE technicians SET active=? WHERE id=?').run(
        Number(req.body.active),
        member.id
      );
      return tech.get(member.id);
    })
  );
  app.get('/api/admin/enquiries', (_req, res) =>
    res.json(db.prepare('SELECT ' + columns + ' FROM enquiries ORDER BY created DESC').all())
  );
  app.get('/api/admin/enquiries/:ref/history', (req, res) => {
    const job = get.get(req.params.ref);
    if (!job) return res.sendStatus(404);
    const jobs = db
      .prepare(`SELECT ref FROM enquiries WHERE phone=? ORDER BY created DESC`)
      .all(job.phone);
    const events = db
      .prepare(
        `SELECT job_events.ref,at,detail FROM job_events JOIN enquiries USING(ref) WHERE phone=? ORDER BY at DESC,id DESC`
      )
      .all(job.phone);
    res.json({ refs: jobs.map(j => j.ref), events });
  });
  app.patch(
    '/api/admin/enquiries/:ref',
    write(req => {
      const old = get.get(req.params.ref);
      if (!old) throw new Problem('Enquiry not found.', 404);
      const {
        version,
        status = old.status,
        notes = old.notes,
        amount = old.amount,
        technicianId = old.technicianId,
        duration = old.duration,
      } = req.body || {};
      let {
        visitAt = old.visitAt,
        followUpAt = old.followUpAt,
        followUpNote = old.followUpNote,
      } = req.body || {};
      if (!Number.isSafeInteger(version)) throw new Problem('Missing record version.');
      if (version !== old.version)
        throw new Problem('This request changed elsewhere. Refresh before editing.', 409);
      if (
        !statuses.includes(status) ||
        typeof notes !== 'string' ||
        notes.length > 3000 ||
        (amount != null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 10000000))
      )
        throw new Problem('Check status, notes and amount. Enter whole rupees.');
      if (
        !durations.includes(duration) ||
        !optionalDate(visitAt) ||
        !optionalDate(followUpAt) ||
        typeof followUpNote !== 'string' ||
        followUpNote.length > 300
      )
        throw new Problem('Check the dates, duration and follow-up note.');
      const now = Date.now();
      const person = Number.isSafeInteger(technicianId) ? tech.get(technicianId) : null;
      if (
        technicianId !== null &&
        (!person || (!person.active && (active(status) || old.technicianId !== technicianId)))
      )
        throw new Problem('Choose an active technician.');
      if (status === 'Scheduled') {
        if (!person || !visitAt)
          throw new Problem('Select a technician and a visit date and time.');
        if ((old.status !== status || old.visitAt !== visitAt) && visitAt <= now)
          throw new Problem('Choose a future appointment time.');
        const conflict = db
          .prepare(
            `SELECT ref FROM enquiries WHERE technicianId=? AND status='Scheduled' AND ref<>?
 AND visitAt<? AND visitAt+duration*60000>? LIMIT 1`
          )
          .get(technicianId, old.ref, visitAt + duration * minute, visitAt);
        if (conflict)
          throw new Problem(
            'Technician already booked for ' + conflict.ref + '. Change the time or technician.',
            409
          );
      } else if (active(status)) {
        if (visitAt && visitAt !== old.visitAt)
          throw new Problem('Set the status to Scheduled to reserve a visit.');
        visitAt = null;
      } else if (visitAt !== old.visitAt) {
        throw new Problem('Save the visit before closing the enquiry.');
      }
      if (status === 'Cancelled') followUpAt = null;
      if (!followUpAt) followUpNote = '';
      if (followUpAt !== old.followUpAt && followUpAt && followUpAt <= now)
        throw new Problem('Choose a future follow-up time.');
      const completedAt =
        status === 'Completed' ? (old.status === 'Completed' ? old.completedAt : now) : null;
      const changes = [];
      if (status !== old.status) changes.push(old.status + ' → ' + status);
      if (technicianId !== old.technicianId)
        changes.push(person ? 'Assigned to ' + person.name : 'Technician unassigned');
      if (visitAt !== old.visitAt || (visitAt && duration !== old.duration))
        changes.push(
          visitAt ? 'Visit · ' + displayTime(visitAt) + ' · ' + duration + ' min' : 'Visit cleared'
        );
      if (old.followUpAt !== followUpAt || old.followUpNote !== followUpNote)
        changes.push(
          followUpAt
            ? 'Follow-up · ' + displayTime(followUpAt) + (followUpNote ? ' · ' + followUpNote : '')
            : (status === 'Cancelled' ? 'Follow-up cancelled' : 'Follow-up closed') +
                (old.followUpNote ? ' · ' + old.followUpNote : '')
        );
      if (notes !== old.notes) changes.push(notes ? 'Notes · ' + notes : 'Notes cleared');
      if (amount !== old.amount)
        changes.push(amount === null ? 'Amount cleared' : 'Collected ₹' + amount);
      if (old.duration !== duration && !visitAt) changes.push('Duration · ' + duration + ' min');
      if (changes.length) {
        book.run(
          status,
          notes,
          amount,
          technicianId,
          visitAt,
          duration,
          followUpAt,
          followUpNote,
          completedAt,
          old.ref,
          version
        );
        record.run(old.ref, now, changes.join('\n'));
      }
      return get.get(old.ref);
    })
  );
}
