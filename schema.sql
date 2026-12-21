CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, provider TEXT NOT NULL, sub TEXT NOT NULL, name TEXT NOT NULL, UNIQUE(provider,sub));
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS expires_idx ON sessions(expires);
CREATE TABLE IF NOT EXISTS usage(day TEXT, account TEXT, count INTEGER DEFAULT 1, PRIMARY KEY(day,account));
CREATE TABLE IF NOT EXISTS visits(browser TEXT PRIMARY KEY, first_day TEXT NOT NULL,last_day TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sales(receipt TEXT PRIMARY KEY, buyer TEXT NOT NULL, net_paise INTEGER NOT NULL CHECK(net_paise>=0), paid_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions(account TEXT PRIMARY KEY, plan TEXT NOT NULL, valid_until INTEGER NOT NULL, payment_id TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY,owner TEXT NOT NULL,digest TEXT NOT NULL,phase TEXT NOT NULL,expires INTEGER NOT NULL,receipt TEXT);
CREATE TABLE IF NOT EXISTS passkeys(id TEXT PRIMARY KEY,account TEXT UNIQUE NOT NULL,public_key TEXT NOT NULL,counter INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY,challenge TEXT NOT NULL,kind TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS throttles(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,document TEXT NOT NULL,revision INTEGER NOT NULL,updated INTEGER NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner,deleted,updated);
CREATE TABLE IF NOT EXISTS project_history(
 owner TEXT NOT NULL, project TEXT NOT NULL, revision INTEGER NOT NULL,
 name TEXT NOT NULL, document TEXT NOT NULL, updated INTEGER NOT NULL,
 PRIMARY KEY(owner,project,revision)
);
CREATE TABLE IF NOT EXISTS operations(
 id INTEGER PRIMARY KEY, event TEXT NOT NULL, actor TEXT, created INTEGER NOT NULL, units INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS operations_by_time ON operations(created,event);
CREATE INDEX IF NOT EXISTS releases_expires ON releases(expires);
CREATE INDEX IF NOT EXISTS project_expiry ON projects(deleted,updated);
CREATE INDEX IF NOT EXISTS throttles_expiry ON throttles(expires);
CREATE INDEX IF NOT EXISTS challenges_expiry ON challenges(expires);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account);
CREATE TABLE IF NOT EXISTS controls(feature TEXT PRIMARY KEY, paused INTEGER NOT NULL CHECK(paused IN (0,1)));
CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY, applied TEXT NOT NULL);
INSERT OR IGNORE INTO migrations VALUES(19,datetime('now'));
CREATE TABLE IF NOT EXISTS admin_sessions(digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS admin_session_expiry ON admin_sessions(expires);
INSERT OR IGNORE INTO migrations VALUES(1901,datetime('now'));
