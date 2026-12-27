CREATE TABLE enquiries (
  ref TEXT PRIMARY KEY, requestKey TEXT UNIQUE NOT NULL, created TEXT NOT NULL,
  name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
  appliance TEXT NOT NULL, issue TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'New',
  notes TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 0,
  businessMail TEXT NOT NULL DEFAULT 'Pending', customerMail TEXT NOT NULL DEFAULT 'Pending'
);
CREATE INDEX enquiries_created ON enquiries(created);
CREATE TABLE gallery (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, alt TEXT NOT NULL, uploadedAt TEXT NOT NULL,
  mime TEXT NOT NULL, image BLOB NOT NULL CHECK(length(image) <= 1500000)
);
CREATE TABLE hidden_defaults (id TEXT PRIMARY KEY);
CREATE TABLE sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE limits (bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE INDEX limit_expiry ON limits(expires);
CREATE TABLE mail_usage (day TEXT PRIMARY KEY, sent INTEGER NOT NULL);
