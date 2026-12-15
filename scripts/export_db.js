import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || "data");
const dbPath = path.resolve(process.env.DB_PATH || path.join(dataDir, "snab-expert.db"));
const backupsDir = path.resolve(process.cwd(), "backups");

if (!fs.existsSync(dbPath)) {
  console.error(`[db:export] Database file not found at ${dbPath}`);
  process.exit(1);
}

fs.mkdirSync(backupsDir, { recursive: true });

const db = new DatabaseSync(dbPath, { open: true });
const authAccounts = db.prepare("SELECT * FROM auth_accounts").all();
const documents = db.prepare("SELECT * FROM documents").all();
db.close();

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outFile = path.join(backupsDir, `snab-expert-backup-${timestamp}.json`);

const payload = {
  exportedAt: new Date().toISOString(),
  version: "2.0.0",
  engine: "local-sqlite",
  auth_accounts: authAccounts,
  documents,
};

fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), "utf8");
console.log(
  `[db:export] Exported ${authAccounts.length} accounts and ${documents.length} documents to:\n  ${outFile}`
);
