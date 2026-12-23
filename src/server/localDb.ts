import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

export type LocalUserRole = "super_admin" | "admin" | "employee";

export interface AuthAccount {
  uid: string;
  email: string;
  password_hash: string;
  role: LocalUserRole;
  company_id: string;
  custom_id: string | null;
  created_at: string;
}

export interface SessionPayload {
  uid: string;
  email: string;
  role: LocalUserRole;
  companyId: string;
  exp: number;
}

export interface StoredDoc {
  id: string;
  collectionPath: string;
  data: Record<string, any>;
  companyId: string;
  createdAt: string;
  updatedAt: string;
}

export interface QueryFilter {
  field: string;
  op: "==" | "!=" | "<" | "<=" | ">" | ">=" | "in" | "array-contains";
  value: any;
}

export interface QueryOrder {
  field: string;
  direction: "asc" | "desc";
}

export interface BatchOp {
  type: "set" | "update" | "delete";
  collectionPath: string;
  docId: string;
  data?: Record<string, any>;
  merge?: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || "data");
const DB_FILE = path.resolve(
  process.env.DB_PATH || path.join(DATA_DIR, "snab-expert.db")
);
export const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || path.join(DATA_DIR, "uploads")
);

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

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

  CREATE INDEX IF NOT EXISTS idx_documents_collection ON documents (collection_path);
  CREATE INDEX IF NOT EXISTS idx_documents_company ON documents (company_id);
  CREATE INDEX IF NOT EXISTS idx_documents_col_company ON documents (collection_path, company_id);
`);

// Session signing key: read from env or generate a strong per-process fallback
const SESSION_SECRET: Buffer = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? Buffer.from(process.env.SESSION_SECRET, "utf8")
  : crypto.randomBytes(32);

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed || typeof parsed.uid !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if ((parsed as any).purpose) {
      // Never accept file preview tokens as session tokens
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface FilePreviewPayload {
  purpose: "file_preview";
  uid: string;
  company: string;
  file: string;
  exp: number;
}

const FILE_PREVIEW_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function signFilePreviewToken(params: { uid: string; company: string; file: string }): string {
  const fullPayload: FilePreviewPayload = {
    purpose: "file_preview",
    uid: params.uid,
    company: params.company,
    file: params.file,
    exp: Date.now() + FILE_PREVIEW_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`preview:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyFilePreviewToken(
  token: string,
  expectedCompany: string,
  expectedFile: string
): FilePreviewPayload | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`preview:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as FilePreviewPayload;
    if (
      !parsed ||
      parsed.purpose !== "file_preview" ||
      typeof parsed.uid !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (parsed.company !== expectedCompany || parsed.file !== expectedFile) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ============================================================================
// Auth Account Helpers
// ============================================================================

export function countAuthAccounts(): number {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM auth_accounts").get() as { cnt: number };
  return Number(row?.cnt || 0);
}

export function findAuthByEmail(email: string): AuthAccount | null {
  const row = db
    .prepare("SELECT * FROM auth_accounts WHERE LOWER(email) = LOWER(?) LIMIT 1")
    .get(email.trim()) as unknown as AuthAccount | undefined;
  return row ?? null;
}

export function findAuthByLogin(identifier: string): AuthAccount | null {
  const clean = identifier.trim();
  if (!clean) return null;
  const row = db
    .prepare(
      "SELECT * FROM auth_accounts WHERE LOWER(email) = LOWER(?) OR (custom_id IS NOT NULL AND LOWER(custom_id) = LOWER(?)) LIMIT 1"
    )
    .get(clean, clean) as unknown as AuthAccount | undefined;
  return row ?? null;
}

export function findAuthByUid(uid: string): AuthAccount | null {
  const row = db
    .prepare("SELECT * FROM auth_accounts WHERE uid = ? LIMIT 1")
    .get(uid) as unknown as AuthAccount | undefined;
  return row ?? null;
}

export function createAuthAccount(params: {
  uid?: string;
  email: string;
  password: string;
  role: LocalUserRole;
  companyId: string;
  customId?: string | null;
}): AuthAccount {
  const uid = params.uid || crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);
  const normalizedEmail = params.email.trim().toLowerCase();

  db.prepare(
    `INSERT INTO auth_accounts (uid, email, password_hash, role, company_id, custom_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid,
    normalizedEmail,
    passwordHash,
    params.role,
    params.companyId || "",
    params.customId || null,
    now
  );

  return {
    uid,
    email: normalizedEmail,
    password_hash: passwordHash,
    role: params.role,
    company_id: params.companyId || "",
    custom_id: params.customId || null,
    created_at: now,
  };
}

export function updateAuthAccountMeta(
  uid: string,
  updates: { role?: LocalUserRole; companyId?: string; customId?: string | null }
): void {
  const existing = findAuthByUid(uid);
  if (!existing) return;
  const nextRole = updates.role ?? existing.role;
  const nextCompany = updates.companyId ?? existing.company_id;
  const nextCustomId = updates.customId !== undefined ? updates.customId : existing.custom_id;
  db.prepare(
    `UPDATE auth_accounts SET role = ?, company_id = ?, custom_id = ? WHERE uid = ?`
  ).run(nextRole, nextCompany, nextCustomId, uid);
}

export function deleteAuthAccount(uid: string): void {
  db.prepare("DELETE FROM auth_accounts WHERE uid = ?").run(uid);
}

export function bootstrapEnvAdmin(): void {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!adminEmail || !adminPassword || adminPassword.length < 6) {
    return;
  }

  const existing = findAuthByEmail(adminEmail);
  if (existing) return;

  const companyId = "default-company";
  const now = new Date().toISOString();
  const account = createAuthAccount({
    email: adminEmail,
    password: adminPassword,
    role: "super_admin",
    companyId,
    customId: "0001",
  });

  if (!getDocument("companies", companyId)) {
    setDocument("companies", companyId, {
      id: companyId,
      name: process.env.DEFAULT_COMPANY_NAME?.trim() || "Snab-Expert",
      ownerId: account.uid,
      createdAt: now,
      settings: { currency: "RUB", vat: 20 },
    });
  }

  setDocument("users", account.uid, {
    email: account.email,
    fullName: process.env.ADMIN_NAME?.trim() || "Super Administrator",
    role: "super_admin",
    isApprover: true,
    companyId,
    customId: "0001",
    createdAt: now,
  });

  setDocument("public_id_map", "0001", {
    email: account.email,
    companyId,
    updatedAt: now,
  });

  console.info(`[LocalDB] Bootstrapped super_admin account from environment (${adminEmail})`);
}

// ============================================================================
// Document CRUD & Query Helpers
// ============================================================================

export function normalizeCollectionPath(raw: string): string {
  return raw
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean)
    .join("/");
}

function resolveCompanyId(collectionPath: string, docId: string, data: Record<string, any>): string {
  if (typeof data.companyId === "string" && data.companyId) {
    return data.companyId;
  }
  if (collectionPath === "companies") {
    return docId;
  }
  // Inherit companyId from parent document for subcollections (e.g. requests/<id>/items)
  const segments = collectionPath.split("/");
  if (segments.length >= 3) {
    const parentCol = segments.slice(0, -2).join("/");
    const parentId = segments[segments.length - 2];
    const parent = getDocument(parentCol, parentId);
    if (parent?.companyId) {
      return parent.companyId;
    }
  }
  return "";
}

function getNestedValue(obj: Record<string, any>, fieldPath: string): any {
  const parts = fieldPath.split(".");
  let current: any = obj;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    current = current[part];
  }
  return current;
}

function matchesFilter(docData: Record<string, any>, docId: string, filter: QueryFilter): boolean {
  const actual = filter.field === "__name__" ? docId : getNestedValue(docData, filter.field);
  const expected = filter.value;

  switch (filter.op) {
    case "==":
      return actual === expected;
    case "!=":
      return actual !== expected;
    case "<":
      return actual !== undefined && actual < expected;
    case "<=":
      return actual !== undefined && actual <= expected;
    case ">":
      return actual !== undefined && actual > expected;
    case ">=":
      return actual !== undefined && actual >= expected;
    case "in":
      return Array.isArray(expected) && expected.includes(actual);
    case "array-contains":
      return Array.isArray(actual) && actual.includes(expected);
    default:
      return true;
  }
}

export function getDocument(collectionPath: string, docId: string): StoredDoc | null {
  const col = normalizeCollectionPath(collectionPath);
  const row = db
    .prepare(
      `SELECT collection_path, doc_id, company_id, data_json, created_at, updated_at
       FROM documents WHERE collection_path = ? AND doc_id = ? LIMIT 1`
    )
    .get(col, docId) as
    | {
        collection_path: string;
        doc_id: string;
        company_id: string;
        data_json: string;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;
  try {
    return {
      id: row.doc_id,
      collectionPath: row.collection_path,
      companyId: row.company_id,
      data: JSON.parse(row.data_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export function setDocument(
  collectionPath: string,
  docId: string,
  data: Record<string, any>,
  merge = false
): StoredDoc {
  const col = normalizeCollectionPath(collectionPath);
  const now = new Date().toISOString();
  const existing = getDocument(col, docId);
  const nextData = merge && existing ? { ...existing.data, ...data } : { ...data };
  const companyId = resolveCompanyId(col, docId, nextData) || existing?.companyId || "";
  const createdAt = existing?.createdAt || now;

  db.prepare(
    `INSERT INTO documents (collection_path, doc_id, company_id, data_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(collection_path, doc_id) DO UPDATE SET
       company_id = excluded.company_id,
       data_json = excluded.data_json,
       updated_at = excluded.updated_at`
  ).run(col, docId, companyId, JSON.stringify(nextData), createdAt, now);

  // Keep auth_accounts metadata synced when a user profile doc is written
  if (col === "users") {
    const roleVal = nextData.role;
    const validRole: LocalUserRole | undefined =
      roleVal === "super_admin" || roleVal === "admin" || roleVal === "employee"
        ? roleVal
        : undefined;
    updateAuthAccountMeta(docId, {
      role: validRole,
      companyId: typeof nextData.companyId === "string" ? nextData.companyId : undefined,
      customId: typeof nextData.customId === "string" ? nextData.customId : undefined,
    });
  }

  emitDbChange(col, docId, companyId);

  return {
    id: docId,
    collectionPath: col,
    companyId,
    data: nextData,
    createdAt,
    updatedAt: now,
  };
}

export function updateDocument(
  collectionPath: string,
  docId: string,
  partial: Record<string, any>
): StoredDoc | null {
  const col = normalizeCollectionPath(collectionPath);
  const existing = getDocument(col, docId);
  if (!existing) return null;

  const merged = { ...existing.data };
  for (const [key, val] of Object.entries(partial)) {
    if (key.includes(".")) {
      const parts = key.split(".");
      let cursor = merged;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cursor[parts[i]] || typeof cursor[parts[i]] !== "object") {
          cursor[parts[i]] = {};
        }
        cursor = cursor[parts[i]];
      }
      cursor[parts[parts.length - 1]] = val;
    } else {
      merged[key] = val;
    }
  }

  return setDocument(col, docId, merged, false);
}

export function deleteDocument(collectionPath: string, docId: string): boolean {
  const col = normalizeCollectionPath(collectionPath);
  const existing = getDocument(col, docId);
  const result = db
    .prepare("DELETE FROM documents WHERE collection_path = ? AND doc_id = ?")
    .run(col, docId);

  // Cascade delete subcollections under <col>/<docId>/...
  const subPrefix = `${col}/${docId}/%`;
  db.prepare("DELETE FROM documents WHERE collection_path LIKE ?").run(subPrefix);

  if (col === "users") {
    deleteAuthAccount(docId);
  }

  emitDbChange(col, docId, existing?.companyId || "");
  return Number(result.changes || 0) > 0;
}

export function queryDocuments(params: {
  collectionPath: string;
  isCollectionGroup?: boolean;
  filters?: QueryFilter[];
  orderBy?: QueryOrder[];
  limit?: number;
  scopedCompanyId?: string | null;
}): StoredDoc[] {
  const col = normalizeCollectionPath(params.collectionPath);
  const filters = params.filters || [];
  const orderBy = params.orderBy || [];

  let rows: Array<{
    collection_path: string;
    doc_id: string;
    company_id: string;
    data_json: string;
    created_at: string;
    updated_at: string;
  }>;

  if (params.isCollectionGroup) {
    if (params.scopedCompanyId) {
      rows = db
        .prepare(
          `SELECT collection_path, doc_id, company_id, data_json, created_at, updated_at
           FROM documents
           WHERE (collection_path = ? OR collection_path LIKE ?) AND company_id = ?`
        )
        .all(col, `%/${col}`, params.scopedCompanyId) as typeof rows;
    } else {
      rows = db
        .prepare(
          `SELECT collection_path, doc_id, company_id, data_json, created_at, updated_at
           FROM documents
           WHERE collection_path = ? OR collection_path LIKE ?`
        )
        .all(col, `%/${col}`) as typeof rows;
    }
  } else if (params.scopedCompanyId) {
    rows = db
      .prepare(
        `SELECT collection_path, doc_id, company_id, data_json, created_at, updated_at
         FROM documents
         WHERE collection_path = ? AND (company_id = ? OR doc_id = ?)`
      )
      .all(col, params.scopedCompanyId, col === "companies" ? params.scopedCompanyId : "__none__") as typeof rows;
  } else {
    rows = db
      .prepare(
        `SELECT collection_path, doc_id, company_id, data_json, created_at, updated_at
         FROM documents WHERE collection_path = ?`
      )
      .all(col) as typeof rows;
  }

  let docs: StoredDoc[] = [];
  for (const row of rows) {
    try {
      const data = JSON.parse(row.data_json);
      if (filters.every((f) => matchesFilter(data, row.doc_id, f))) {
        docs.push({
          id: row.doc_id,
          collectionPath: row.collection_path,
          companyId: row.company_id,
          data,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      }
    } catch {
      // Skip malformed row
    }
  }

  if (orderBy.length > 0) {
    docs.sort((a, b) => {
      for (const ord of orderBy) {
        const va = getNestedValue(a.data, ord.field);
        const vb = getNestedValue(b.data, ord.field);
        if (va === vb) continue;
        if (va == null) return ord.direction === "asc" ? -1 : 1;
        if (vb == null) return ord.direction === "asc" ? 1 : -1;
        const cmp = va < vb ? -1 : 1;
        return ord.direction === "asc" ? cmp : -cmp;
      }
      return 0;
    });
  }

  if (typeof params.limit === "number" && params.limit > 0) {
    docs = docs.slice(0, params.limit);
  }

  return docs;
}

export function runBatchOperations(ops: BatchOp[]): void {
  db.exec("BEGIN TRANSACTION");
  try {
    for (const op of ops) {
      if (op.type === "set") {
        setDocument(op.collectionPath, op.docId, op.data || {}, Boolean(op.merge));
      } else if (op.type === "update") {
        updateDocument(op.collectionPath, op.docId, op.data || {});
      } else if (op.type === "delete") {
        deleteDocument(op.collectionPath, op.docId);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// ============================================================================
// Lightweight Real-Time Event Bus (for Server-Sent Events)
// ============================================================================

export interface DbChangeEvent {
  collectionPath: string;
  docId: string;
  companyId: string;
  ts: number;
}

type EventSubscriber = {
  companyId: string;
  isSuperAdmin: boolean;
  send: (event: DbChangeEvent) => void;
};

const subscribers = new Set<EventSubscriber>();

export function subscribeDbEvents(sub: EventSubscriber): () => void {
  subscribers.add(sub);
  return () => {
    subscribers.delete(sub);
  };
}

export function emitDbChange(collectionPath: string, docId: string, companyId: string): void {
  const event: DbChangeEvent = {
    collectionPath,
    docId,
    companyId,
    ts: Date.now(),
  };
  for (const sub of subscribers) {
    if (sub.isSuperAdmin || !companyId || sub.companyId === companyId) {
      try {
        sub.send(event);
      } catch {
        // Ignore broken client stream
      }
    }
  }
}

export function getDatabasePath(): string {
  return DB_FILE;
}
