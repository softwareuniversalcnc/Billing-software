// Each statement runs inside one libSQL write transaction.
export const schema = [
  'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, preferences TEXT NOT NULL CHECK(json_valid(preferences)))',
  "INSERT OR IGNORE INTO workspace VALUES(1,0,'{}')",
  `CREATE TABLE IF NOT EXISTS masters (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('items','customers','suppliers','process')),
 name TEXT NOT NULL COLLATE NOCASE, details TEXT NOT NULL CHECK(json_valid(details)), position INTEGER NOT NULL,
 UNIQUE(kind,name))`,
  `CREATE TABLE IF NOT EXISTS documents (
 id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, party_id INTEGER REFERENCES masters(id),
 issued TEXT NOT NULL, fy TEXT NOT NULL, series TEXT NOT NULL, serial INTEGER NOT NULL CHECK(serial>0),
 total_paise INTEGER NOT NULL CHECK(total_paise>=0), header TEXT NOT NULL CHECK(json_valid(header)),
 UNIQUE(fy,series,serial))`,
  'CREATE INDEX IF NOT EXISTS party_dates ON documents(party_id,issued)',
  `CREATE TABLE IF NOT EXISTS document_lines (
 id INTEGER PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
 position INTEGER NOT NULL, source_key TEXT REFERENCES sources(key), item_id INTEGER REFERENCES masters(id),
 quantity_micro INTEGER NOT NULL CHECK(quantity_micro>0), amount_paise INTEGER NOT NULL CHECK(amount_paise>=0),
 detail TEXT NOT NULL CHECK(json_valid(detail)), UNIQUE(document_id,position),UNIQUE(document_id,source_key))`,
  `CREATE TABLE IF NOT EXISTS sources (
 key TEXT PRIMARY KEY NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id), line_position INTEGER,
 target TEXT NOT NULL, capacity_micro INTEGER NOT NULL CHECK(capacity_micro>=0),
 detail TEXT NOT NULL CHECK(json_valid(detail)), FOREIGN KEY(document_id,line_position) REFERENCES document_lines(document_id,position))`,
  'CREATE INDEX IF NOT EXISTS source_documents ON sources(document_id,target)',
  'CREATE INDEX IF NOT EXISTS source_usage ON document_lines(source_key)',
  `CREATE VIEW IF NOT EXISTS balances AS SELECT s.*,s.capacity_micro-coalesce((SELECT sum(quantity_micro) FROM document_lines WHERE source_key=s.key),0) AS remaining_micro FROM sources s`,
  `CREATE TRIGGER IF NOT EXISTS enforce_balance BEFORE INSERT ON document_lines WHEN NEW.source_key IS NOT NULL
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM balances b JOIN documents parent ON parent.id=b.document_id
 JOIN documents child ON child.id=NEW.document_id WHERE b.key=NEW.source_key AND child.kind=b.target
 AND child.party_id=parent.party_id AND child.issued>=parent.issued AND NEW.quantity_micro<=b.remaining_micro
 AND (child.kind!='invoice' OR NEW.quantity_micro=b.capacity_micro))
 THEN RAISE(ABORT,'Invalid source or insufficient balance') END;
 END`,
  'CREATE TABLE IF NOT EXISTS audit_log(revision INTEGER PRIMARY KEY, action TEXT NOT NULL, document_id TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS login_limits(bucket TEXT PRIMARY KEY NOT NULL, attempts INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'INSERT OR IGNORE INTO schema_migrations(version) VALUES(1)',
];
export async function migrate(db) {
  const existing = await db.execute(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'",
  );
  if (
    existing.rows.length &&
    (await db.execute('SELECT 1 FROM schema_migrations WHERE version=1')).rows.length
  )
    return;
  await db.batch(schema, 'write');
}
