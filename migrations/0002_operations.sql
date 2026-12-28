CREATE TABLE technicians(id INTEGER PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,active INTEGER NOT NULL DEFAULT 1);
ALTER TABLE enquiries ADD COLUMN technicianId INTEGER REFERENCES technicians(id);
ALTER TABLE enquiries ADD COLUMN visitAt INTEGER;
ALTER TABLE enquiries ADD COLUMN duration INTEGER NOT NULL DEFAULT 60;
ALTER TABLE enquiries ADD COLUMN followUpAt INTEGER;
ALTER TABLE enquiries ADD COLUMN followUpNote TEXT NOT NULL DEFAULT '';
ALTER TABLE enquiries ADD COLUMN completedAt INTEGER;
ALTER TABLE enquiries ADD COLUMN locality TEXT DEFAULT '';
ALTER TABLE enquiries ADD COLUMN preferredDate TEXT DEFAULT '';
ALTER TABLE enquiries ADD COLUMN preferredTime TEXT DEFAULT '';
ALTER TABLE enquiries ADD COLUMN channel TEXT DEFAULT 'Unattributed';
ALTER TABLE enquiries ADD COLUMN amount INTEGER;
ALTER TABLE enquiries ADD COLUMN photo BLOB;
CREATE INDEX visit_slots ON enquiries(technicianId,visitAt) WHERE status='Scheduled';
CREATE INDEX service_phone ON enquiries(phone);
CREATE TABLE job_events(id INTEGER PRIMARY KEY, ref TEXT NOT NULL REFERENCES enquiries(ref), at INTEGER NOT NULL, detail TEXT NOT NULL);
CREATE INDEX job_events_ref ON job_events(ref);
CREATE TABLE activity(day TEXT, event TEXT, channel TEXT, page TEXT, total INTEGER NOT NULL, PRIMARY KEY(day,event,channel,page));
-- An optimistic lock covers cross-record validation and the corresponding audit writes.
CREATE TABLE admin_state(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL CONSTRAINT stale_revision CHECK(revision>=0), lastTick INTEGER);
INSERT INTO admin_state VALUES(1,0,NULL);
CREATE TABLE contracts(
 id TEXT PRIMARY KEY, ref TEXT NOT NULL REFERENCES enquiries(ref), plan TEXT NOT NULL,
 appliance TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, fee INTEGER NOT NULL,
 visits INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,nextVisit TEXT NOT NULL,
 cancelled INTEGER NOT NULL DEFAULT 0,renewedBy TEXT REFERENCES contracts(id),
 version INTEGER NOT NULL DEFAULT 0);
CREATE INDEX contract_job ON contracts(ref);
CREATE TABLE contract_visits(
 contractId TEXT REFERENCES contracts(id),sequence INTEGER NOT NULL,serviced TEXT NOT NULL,notes TEXT NOT NULL,
 PRIMARY KEY(contractId,sequence));
CREATE TABLE contact_preferences(
 ref TEXT PRIMARY KEY REFERENCES enquiries(ref),enabled INTEGER NOT NULL, changed INTEGER NOT NULL);
CREATE TABLE reminder_log(
 key TEXT NOT NULL, channel TEXT NOT NULL, ref TEXT NOT NULL, kind TEXT NOT NULL,
 status TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 1,
 firstTry INTEGER NOT NULL, PRIMARY KEY(key,channel));
CREATE INDEX reminder_date ON reminder_log(at);
