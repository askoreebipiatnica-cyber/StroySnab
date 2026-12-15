import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

const inputArg = process.argv[2];
const backupsDir = path.resolve(process.cwd(), "backups");

let backupFile = inputArg ? path.resolve(process.cwd(), inputArg) : "";
if (!backupFile) {
  if (!fs.existsSync(backupsDir)) {
    console.error("[db:import] Usage: npm run db:import -- backups/<backup-file>.json");
    process.exit(1);
  }
  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse();
  if (files.length === 0) {
    console.error("[db:import] No backup JSON files found in ./backups");
    process.exit(1);
  }
  backupFile = path.join(backupsDir, files[0]);
}

if (!fs.existsSync(backupFile)) {
  console.error(`[db:import] Backup file not found: ${backupFile}`);
  process.exit(1);
}

const payload = JSON.parse(fs.readFileSync(backupFile, "utf8"));
const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || "data");
const dbPath = path.resolve(process.env.DB_PATH || path.join(dataDir, "snab-expert.db"));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS auth_accounts (
    uid TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'employee',
    company_id TEXT NOT NULL DEFAULT '',
    custom_id TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS documents (
    collection_path TEXT NOT NULL,
    doc_id TEXT NOT NULL,
    company_id TEXT NOT NULL DEFAULT '',
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (collection_path, doc_id)
  );
`);

const insertAccount = db.prepare(`
  INSERT INTO auth_accounts (uid, email, password_hash, role, company_id, custom_id, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(uid) DO UPDATE SET
    email = excluded.email,
    password_hash = excluded.password_hash,
    role = excluded.role,
    company_id = excluded.company_id,
    custom_id = excluded.custom_id
`);

const insertDoc = db.prepare(`
  INSERT INTO documents (collection_path, doc_id, company_id, data_json, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(collection_path, doc_id) DO UPDATE SET
    company_id = excluded.company_id,
    data_json = excluded.data_json,
    updated_at = excluded.updated_at
`);

db.exec("BEGIN TRANSACTION");
try {
  for (const acc of payload.auth_accounts || []) {
    insertAccount.run(
      acc.uid,
      acc.email,
      acc.password_hash,
      acc.role || "employee",
      acc.company_id || "",
      acc.custom_id ?? null,
      acc.created_at || new Date().toISOString()
    );
  }
  for (const docRow of payload.documents || []) {
    insertDoc.run(
      docRow.collection_path,
      docRow.doc_id,
      docRow.company_id || "",
      docRow.data_json,
      docRow.created_at || new Date().toISOString(),
      docRow.updated_at || new Date().toISOString()
    );
  }
  db.exec("COMMIT");
} catch (err) {
  db.exec("ROLLBACK");
  throw err;
} finally {
  db.close();
}

console.log(
  `[db:import] Restored ${(payload.auth_accounts || []).length} accounts and ${(payload.documents || []).length} documents from:\n  ${backupFile}`
);
