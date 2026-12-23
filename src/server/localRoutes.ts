import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";
import {
  UPLOADS_DIR,
  bootstrapEnvAdmin,
  countAuthAccounts,
  createAuthAccount,
  deleteDocument,
  findAuthByEmail,
  findAuthByLogin,
  findAuthByUid,
  getDocument,
  normalizeCollectionPath,
  queryDocuments,
  runBatchOperations,
  setDocument,
  signFilePreviewToken,
  signSessionToken,
  subscribeDbEvents,
  updateDocument,
  verifyFilePreviewToken,
  verifyPassword,
  verifySessionToken,
  type BatchOp,
  type LocalUserRole,
  type QueryFilter,
  type QueryOrder,
} from "./localDb";

const COOKIE_NAME = "snab_session";
const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9._-]{1,128}$/;

const ALLOWED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".txt",
  ".zip",
]);

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
};

export interface VerifiedRequestUser {
  uid: string;
  email: string;
  role: LocalUserRole;
  companyId: string;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function setSessionCookie(res: express.Response, req: express.Request, token: string): void {
  const isSecure =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${7 * 24 * 60 * 60}`,
    isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax",
  ];
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(res: express.Response, req: express.Request): void {
  const isSecure =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";
  const attrs = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax",
  ];
  res.setHeader("Set-Cookie", attrs.join("; "));
}

export function extractTokenFromRequest(req: express.Request): string | null {
  const authHeader = req.headers["authorization"];
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return cookies[COOKIE_NAME];
  }
  return null;
}

export function resolveAuthenticatedUser(req: express.Request): VerifiedRequestUser | null {
  const authHeader = req.headers["authorization"];
  const hasBearer = Boolean(authHeader && authHeader.startsWith("Bearer ") && authHeader.slice(7).trim());

  // For cookie-authenticated mutating requests without a Bearer token, require X-Requested-With or same-origin
  const isMutating = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
  if (!hasBearer && isMutating) {
    const requestedWith = req.headers["x-requested-with"];
    const origin = req.headers["origin"];
    const host = (req.headers["x-forwarded-host"] || req.headers["host"] || "") as string;
    let originMatches = false;
    if (typeof origin === "string" && host) {
      try {
        originMatches = new URL(origin).host === host.split(",")[0].trim();
      } catch {
        originMatches = false;
      }
    }
    if (!requestedWith && !originMatches) {
      return null;
    }
  }

  const token = extractTokenFromRequest(req);
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  // Always verify live account state from SQLite so deleted users or role updates apply immediately
  const account = findAuthByUid(payload.uid);
  if (!account) return null;

  return {
    uid: account.uid,
    email: account.email,
    role: account.role,
    companyId: account.company_id,
  };
}

function isValidCollectionPath(raw: string): boolean {
  if (!raw || raw.length > 240) return false;
  const segments = raw.split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 5) return false;
  return segments.every((s) => SAFE_SEGMENT_REGEX.test(s));
}

function canReadDocument(
  user: VerifiedRequestUser | null,
  collectionPath: string,
  docId: string,
  docCompanyId: string
): boolean {
  // Public unauthenticated lookups allowed strictly for login ID resolution and invite banner
  if (!user) {
    return collectionPath === "public_id_map" || collectionPath === "companies";
  }
  if (user.role === "super_admin") return true;
  if (collectionPath === "public_id_map") return true;
  if (collectionPath === "users" && docId === user.uid) return true;
  if (collectionPath === "companies" && docId === user.companyId) return true;
  if (!docCompanyId) return false;
  return docCompanyId === user.companyId;
}

function canUserViewBudget(user: VerifiedRequestUser | null): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "super_admin") return true;
  const profileDoc = getDocument("users", user.uid);
  return profileDoc?.data?.canViewBudget === true;
}

function sanitizeDocDataForUser(
  user: VerifiedRequestUser | null,
  collectionPath: string,
  data: Record<string, any>
): Record<string, any> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  if (canUserViewBudget(user)) return data;

  if (collectionPath === "projects") {
    if ("budgetLimit" in data || "budgetCodeLimits" in data) {
      const copy = { ...data };
      delete copy.budgetLimit;
      delete copy.budgetCodeLimits;
      return copy;
    }
  } else if (collectionPath === "budget_codes") {
    if ("budgetLimit" in data) {
      const copy = { ...data };
      delete copy.budgetLimit;
      return copy;
    }
  } else if (collectionPath === "requests") {
    if ("totalCost" in data || "budgetOverrunAmount" in data) {
      const copy = { ...data };
      delete copy.totalCost;
      delete copy.budgetOverrunAmount;
      return copy;
    }
  }
  return data;
}

function parseNonNegativeMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).replace(/\s+/g, "").replace(",", "."));
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function sanitizeBudgetWritePayload(
  user: VerifiedRequestUser,
  collectionPath: string,
  payload: Record<string, any> | undefined,
  existingData: Record<string, any> | undefined,
  isOverwriteSet: boolean
): void {
  if (!payload) return;

  if (canUserViewBudget(user)) {
    if (collectionPath === "projects" && "budgetLimit" in payload) {
      payload.budgetLimit = parseNonNegativeMoney(payload.budgetLimit);
    }
    if (collectionPath === "budget_codes" && "budgetLimit" in payload) {
      payload.budgetLimit = parseNonNegativeMoney(payload.budgetLimit);
    }
    if (collectionPath === "requests" && "totalCost" in payload) {
      payload.totalCost = parseNonNegativeMoney(payload.totalCost);
    }
    return;
  }

  // Non-budget users cannot write, alter, or erase confidential monetary fields
  if (collectionPath === "projects") {
    delete payload.budgetLimit;
    delete payload.budgetCodeLimits;
    if (isOverwriteSet && existingData) {
      if (existingData.budgetLimit !== undefined) payload.budgetLimit = existingData.budgetLimit;
      if (existingData.budgetCodeLimits !== undefined) payload.budgetCodeLimits = existingData.budgetCodeLimits;
    }
  } else if (collectionPath === "budget_codes") {
    delete payload.budgetLimit;
    if (isOverwriteSet && existingData && existingData.budgetLimit !== undefined) {
      payload.budgetLimit = existingData.budgetLimit;
    }
  } else if (collectionPath === "requests") {
    delete payload.totalCost;
    delete payload.budgetOverrunAmount;
    if (isOverwriteSet && existingData) {
      if (existingData.totalCost !== undefined) payload.totalCost = existingData.totalCost;
      if (existingData.budgetOverrunAmount !== undefined) payload.budgetOverrunAmount = existingData.budgetOverrunAmount;
    }
  }
}

function canWriteDocument(
  user: VerifiedRequestUser,
  collectionPath: string,
  docId: string,
  targetCompanyId: string,
  data?: Record<string, any>
): { ok: boolean; reason?: string } {
  const isSuper = user.role === "super_admin";
  const isAdmin = user.role === "admin" || isSuper;

  // Prevent non-super-admins from writing across company boundaries
  if (!isSuper && user.companyId && targetCompanyId && targetCompanyId !== user.companyId) {
    return { ok: false, reason: "Cross-company write denied" };
  }

  // Prevent role or privilege escalation by non-admins
  if (collectionPath === "users") {
    if (!isAdmin && docId !== user.uid) {
      return { ok: false, reason: "Admin role required to modify other users" };
    }
    if (!isSuper && data?.role === "super_admin") {
      return { ok: false, reason: "Cannot assign super_admin role" };
    }
    if (!isAdmin && data?.role && data.role !== user.role) {
      return { ok: false, reason: "Cannot escalate own role" };
    }
    if (!isAdmin && data) {
      const existingUser = getDocument("users", docId);
      if ("canViewBudget" in data) {
        const nextBudgetFlag = Boolean(data.canViewBudget);
        const currentBudgetFlag = Boolean(existingUser?.data?.canViewBudget);
        if (nextBudgetFlag !== currentBudgetFlag) {
          return { ok: false, reason: "Admin role required to modify budget visibility permission" };
        }
      }
      if ("isApprover" in data) {
        const nextApproverFlag = Boolean(data.isApprover);
        const currentApproverFlag = Boolean(existingUser?.data?.isApprover);
        if (nextApproverFlag !== currentApproverFlag) {
          return { ok: false, reason: "Admin role required to modify approver permission" };
        }
      }
    }
  }

  if (collectionPath === "companies") {
    if (!isAdmin && user.companyId && docId !== user.companyId) {
      return { ok: false, reason: "Admin role required to modify companies" };
    }
  }

  // Enforce assignee/admin-only reassignment on already-claimed procurement requests
  if (collectionPath === "requests" && data) {
    const existingReq = getDocument("requests", docId);
    if (existingReq) {
      const currentAssigneeId = existingReq.data?.workingById || existingReq.data?.procurementUserId || "";
      const isChangingAssignee =
        (data.workingById !== undefined && data.workingById !== existingReq.data?.workingById) ||
        (data.procurementUserId !== undefined && data.procurementUserId !== existingReq.data?.procurementUserId);
      const isReleasingWorking =
        existingReq.data?.status === "working" && data.status === "approved";

      if (currentAssigneeId && (isChangingAssignee || isReleasingWorking)) {
        if (!isAdmin && currentAssigneeId !== user.uid) {
          return {
            ok: false,
            reason: "Only the assigned procurement employee or an administrator can reassign this request",
          };
        }
      }
    }
  }

  // Enforce assignee/admin-only bill/quote attachment uploads on claimed requests
  const attachmentMatch = collectionPath.match(/^requests\/([^/]+)\/attachments$/);
  if (attachmentMatch && data?.category === "bill") {
    const parentReq = getDocument("requests", attachmentMatch[1]);
    if (!parentReq) {
      return { ok: false, reason: "Parent request not found" };
    }
    if (!isSuper && user.companyId && parentReq.companyId && parentReq.companyId !== user.companyId) {
      return { ok: false, reason: "Cross-company write denied" };
    }
    const currentAssigneeId = parentReq.data?.workingById || parentReq.data?.procurementUserId || "";
    if (currentAssigneeId && !isAdmin && currentAssigneeId !== user.uid) {
      return {
        ok: false,
        reason: "Only the assigned procurement employee or an administrator can upload invoices or quotes",
      };
    }
  }

  // Enforce company-scoped, non-spoofable per-request chat messages
  const messageMatch = collectionPath.match(/^requests\/([^/]+)\/messages$/);
  if (messageMatch) {
    const parentReq = getDocument("requests", messageMatch[1]);
    if (!parentReq) {
      return { ok: false, reason: "Parent request not found" };
    }
    if (!isSuper && user.companyId && parentReq.companyId && parentReq.companyId !== user.companyId) {
      return { ok: false, reason: "Cross-company chat write denied" };
    }
    const existingMsg = getDocument(collectionPath, docId);
    if (existingMsg && !isAdmin && existingMsg.data?.senderId !== user.uid) {
      return { ok: false, reason: "Cannot modify or delete another user's message" };
    }
    if (data && !existingMsg) {
      data.senderId = user.uid;
      if (parentReq.companyId) {
        data.companyId = parentReq.companyId;
      }
    }
  }

  return { ok: true };
}

export function registerLocalRoutes(
  app: express.Express,
  authLimiter: express.RequestHandler
): void {
  bootstrapEnvAdmin();

  // ==========================================================================
  // 1. Authentication Routes (/api/auth/*)
  // ==========================================================================

  app.get("/api/auth/status", (_req, res) => {
    res.json({
      mode: "local-sqlite",
      initialized: countAuthAccounts() > 0,
    });
  });

  app.get("/api/auth/me", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.json({ user: null, token: null });
    }
    const freshToken = signSessionToken({
      uid: user.uid,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    });
    const profileDoc = getDocument("users", user.uid);
    return res.json({
      user: {
        uid: user.uid,
        email: user.email,
        displayName: profileDoc?.data?.fullName || null,
        role: user.role,
        companyId: user.companyId,
      },
      token: freshToken,
    });
  });

  app.post("/api/auth/register", authLimiter, (req, res) => {
    const { email, password } = req.body ?? {};
    if (
      typeof email !== "string" ||
      !EMAIL_REGEX.test(email.trim()) ||
      typeof password !== "string" ||
      password.length < 6 ||
      password.length > 128
    ) {
      return res.status(400).json({
        code: "auth/weak-password",
        error: "Valid email and password (min 6 characters) are required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (findAuthByEmail(normalizedEmail)) {
      return res.status(409).json({
        code: "auth/email-already-in-use",
        error: "An account with this email already exists",
      });
    }

    // First account ever registered on a fresh server becomes super_admin automatically!
    const isFirstAccount = countAuthAccounts() === 0;
    const role: LocalUserRole = isFirstAccount ? "super_admin" : "admin";

    const account = createAuthAccount({
      email: normalizedEmail,
      password,
      role,
      companyId: "",
    });

    const token = signSessionToken({
      uid: account.uid,
      email: account.email,
      role: account.role,
      companyId: account.company_id,
    });
    setSessionCookie(res, req, token);

    return res.status(201).json({
      user: {
        uid: account.uid,
        email: account.email,
        displayName: null,
        role: account.role,
        companyId: account.company_id,
      },
      token,
      isFirstAccount,
    });
  });

  app.post("/api/auth/login", authLimiter, (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({
        code: "auth/invalid-credential",
        error: "Email and password are required",
      });
    }

    const account = findAuthByLogin(email.trim());
    if (!account || !verifyPassword(password, account.password_hash)) {
      return res.status(401).json({
        code: "auth/invalid-credential",
        error: "Invalid email or password",
      });
    }

    const token = signSessionToken({
      uid: account.uid,
      email: account.email,
      role: account.role,
      companyId: account.company_id,
    });
    setSessionCookie(res, req, token);

    const profileDoc = getDocument("users", account.uid);
    return res.json({
      user: {
        uid: account.uid,
        email: account.email,
        displayName: profileDoc?.data?.fullName || null,
        role: account.role,
        companyId: account.company_id,
      },
      token,
    });
  });

  // Admin creates a new employee account without switching the admin's own session
  app.post("/api/auth/create-user", authLimiter, (req, res) => {
    const caller = resolveAuthenticatedUser(req);
    if (!caller || (caller.role !== "admin" && caller.role !== "super_admin")) {
      return res.status(403).json({
        code: "auth/insufficient-permission",
        error: "Only administrators can create employee accounts",
      });
    }

    const { email, password, role, companyId, customId } = req.body ?? {};
    if (
      typeof email !== "string" ||
      !email.trim().includes("@") ||
      typeof password !== "string" ||
      password.length < 6 ||
      password.length > 128
    ) {
      return res.status(400).json({
        code: "auth/weak-password",
        error: "Valid email/login and password (min 6 chars) are required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (findAuthByEmail(normalizedEmail)) {
      return res.status(409).json({
        code: "auth/email-already-in-use",
        error: "Account already exists",
      });
    }

    const targetCompany =
      caller.role === "super_admin" && typeof companyId === "string" && companyId.trim()
        ? companyId.trim()
        : caller.companyId;

    const safeRole: LocalUserRole =
      role === "super_admin" && caller.role === "super_admin"
        ? "super_admin"
        : role === "admin"
        ? "admin"
        : "employee";

    const account = createAuthAccount({
      email: normalizedEmail,
      password,
      role: safeRole,
      companyId: targetCompany,
      customId: typeof customId === "string" ? customId.trim() : null,
    });

    return res.status(201).json({
      user: {
        uid: account.uid,
        email: account.email,
        role: account.role,
        companyId: account.company_id,
      },
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    clearSessionCookie(res, req);
    res.json({ success: true });
  });

  // ==========================================================================
  // 2. Local SQLite Document API (/api/db/*)
  // ==========================================================================

  app.get("/api/db/doc", (req, res) => {
    const rawCol = String(req.query.collection || "");
    const docId = String(req.query.id || "");
    const col = normalizeCollectionPath(rawCol);

    if (!isValidCollectionPath(col) || !SAFE_SEGMENT_REGEX.test(docId)) {
      return res.status(400).json({ error: "Invalid collection or document id" });
    }

    const user = resolveAuthenticatedUser(req);
    const stored = getDocument(col, docId);

    if (!stored) {
      // Allow unauthenticated existence checks on public_id_map & companies
      if (!user && col !== "public_id_map" && col !== "companies") {
        return res.status(401).json({ error: "Authentication required" });
      }
      return res.json({ exists: false, id: docId, data: null });
    }

    if (!canReadDocument(user, col, docId, stored.companyId)) {
      return res.status(user ? 403 : 401).json({ error: "Missing or insufficient permissions" });
    }

    // Minimize unauthenticated payloads strictly to login / invite needs
    if (!user) {
      if (col === "public_id_map") {
        return res.json({
          exists: true,
          id: stored.id,
          data: { email: stored.data.email, companyId: stored.data.companyId },
        });
      }
      if (col === "companies") {
        return res.json({
          exists: true,
          id: stored.id,
          data: { id: stored.id, name: stored.data.name },
        });
      }
    }

    return res.json({
      exists: true,
      id: stored.id,
      data: sanitizeDocDataForUser(user, col, stored.data),
    });
  });

  app.post("/api/db/query", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { collectionPath, isCollectionGroup, filters, orderBy, limit } = req.body ?? {};
    const col = normalizeCollectionPath(String(collectionPath || ""));
    if (!isValidCollectionPath(col)) {
      return res.status(400).json({ error: "Invalid collection path" });
    }

    const safeFilters: QueryFilter[] = Array.isArray(filters) ? filters : [];
    const safeOrder: QueryOrder[] = Array.isArray(orderBy) ? orderBy : [];
    const safeLimit = typeof limit === "number" && Number.isFinite(limit) ? Math.min(limit, 5000) : undefined;

    // Enforce tenant isolation automatically for non-super-admins
    const scopedCompanyId =
      user.role === "super_admin" || col === "public_id_map" ? null : user.companyId || "__none__";

    const docs = queryDocuments({
      collectionPath: col,
      isCollectionGroup: Boolean(isCollectionGroup),
      filters: safeFilters,
      orderBy: safeOrder,
      limit: safeLimit,
      scopedCompanyId,
    });

    return res.json({
      docs: docs.map((d) => ({
        id: d.id,
        collectionPath: d.collectionPath,
        data: sanitizeDocDataForUser(user, d.collectionPath, d.data),
      })),
    });
  });

  app.post("/api/db/doc", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { collectionPath, docId, data, merge, mode } = req.body ?? {};
    const col = normalizeCollectionPath(String(collectionPath || ""));
    if (!isValidCollectionPath(col)) {
      return res.status(400).json({ error: "Invalid collection path" });
    }

    const resolvedDocId =
      typeof docId === "string" && docId.trim() ? docId.trim() : crypto.randomUUID();
    if (!SAFE_SEGMENT_REGEX.test(resolvedDocId)) {
      return res.status(400).json({ error: "Invalid document id" });
    }

    const payload: Record<string, any> =
      data && typeof data === "object" && !Array.isArray(data) ? { ...data } : {};

    // Auto-stamp companyId for non-super-admins if missing
    if (user.role !== "super_admin" && user.companyId && !payload.companyId && col !== "companies") {
      payload.companyId = user.companyId;
    }

    const existing = getDocument(col, resolvedDocId);
    const targetCompanyId =
      (typeof payload.companyId === "string" && payload.companyId) ||
      existing?.companyId ||
      (col === "companies" ? resolvedDocId : user.companyId);

    // If first-run user was created as super_admin, keep super_admin when Login writes initial profile
    if (col === "users" && resolvedDocId === user.uid && user.role === "super_admin") {
      payload.role = "super_admin";
    }

    const check = canWriteDocument(user, col, resolvedDocId, targetCompanyId, payload);
    if (!check.ok) {
      return res.status(403).json({ error: check.reason || "Missing or insufficient permissions" });
    }

    sanitizeBudgetWritePayload(user, col, payload, existing?.data, mode !== "update" && !merge);

    const saved =
      mode === "update"
        ? updateDocument(col, resolvedDocId, payload)
        : setDocument(col, resolvedDocId, payload, Boolean(merge));

    if (!saved) {
      return res.status(404).json({ error: "Document not found" });
    }

    return res.json({
      id: saved.id,
      data: sanitizeDocDataForUser(user, col, saved.data),
    });
  });

  app.delete("/api/db/doc", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const col = normalizeCollectionPath(String(req.query.collection || ""));
    const docId = String(req.query.id || "");
    if (!isValidCollectionPath(col) || !SAFE_SEGMENT_REGEX.test(docId)) {
      return res.status(400).json({ error: "Invalid collection or document id" });
    }

    const existing = getDocument(col, docId);
    if (!existing) {
      return res.json({ deleted: false });
    }

    const check = canWriteDocument(user, col, docId, existing.companyId);
    if (!check.ok) {
      return res.status(403).json({ error: check.reason || "Missing or insufficient permissions" });
    }

    const deleted = deleteDocument(col, docId);
    return res.json({ deleted });
  });

  app.post("/api/db/batch", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { ops } = req.body ?? {};
    if (!Array.isArray(ops) || ops.length === 0 || ops.length > 500) {
      return res.status(400).json({ error: "Batch must contain between 1 and 500 operations" });
    }

    const validatedOps: BatchOp[] = [];
    for (const raw of ops) {
      const col = normalizeCollectionPath(String(raw?.collectionPath || ""));
      const docId = String(raw?.docId || "");
      const opType = raw?.type;
      if (
        !isValidCollectionPath(col) ||
        !SAFE_SEGMENT_REGEX.test(docId) ||
        (opType !== "set" && opType !== "update" && opType !== "delete")
      ) {
        return res.status(400).json({ error: "Invalid batch operation" });
      }

      const existing = getDocument(col, docId);
      const dataObj =
        raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)
          ? { ...raw.data }
          : undefined;

      const targetCompanyId =
        (typeof dataObj?.companyId === "string" && dataObj.companyId) ||
        existing?.companyId ||
        (col === "companies" ? docId : user.companyId);

      const check = canWriteDocument(user, col, docId, targetCompanyId, dataObj);
      if (!check.ok) {
        return res.status(403).json({ error: check.reason || "Missing or insufficient permissions" });
      }

      if (opType !== "delete") {
        sanitizeBudgetWritePayload(user, col, dataObj, existing?.data, opType === "set" && !raw.merge);
      }

      validatedOps.push({
        type: opType,
        collectionPath: col,
        docId,
        data: dataObj,
        merge: Boolean(raw.merge),
      });
    }

    runBatchOperations(validatedOps);
    return res.json({ success: true, count: validatedOps.length });
  });

  // Server-Sent Events (SSE) for live onSnapshot reactivity
  app.get("/api/db/events", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // Important for Nginx reverse proxy!
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: "connected", ts: Date.now() })}\n\n`);

    const unsubscribe = subscribeDbEvents({
      companyId: user.companyId,
      isSuperAdmin: user.role === "super_admin",
      send: (event) => {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      },
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        // Closed
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // ==========================================================================
  // 3. Local File Attachment Storage (/api/storage/*)
  // ==========================================================================

  app.post("/api/storage/upload", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { filename, contentBase64 } = req.body ?? {};
    if (typeof filename !== "string" || typeof contentBase64 !== "string") {
      return res.status(400).json({ error: "filename and contentBase64 are required" });
    }

    const ext = path.extname(filename).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return res.status(400).json({ error: "File type not permitted" });
    }

    const rawBase64 = contentBase64.includes(",")
      ? contentBase64.slice(contentBase64.indexOf(",") + 1)
      : contentBase64;
    const buffer = Buffer.from(rawBase64, "base64");
    const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      return res.status(400).json({ error: "File size must be between 1 byte and 15 MB" });
    }

    const safeCompany = (user.companyId || "shared").replace(/[^a-zA-Z0-9_-]/g, "_");
    const storedName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`;
    const companyDir = path.resolve(UPLOADS_DIR, safeCompany);

    // Strict path confinement check
    if (!companyDir.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(400).json({ error: "Invalid storage directory" });
    }
    fs.mkdirSync(companyDir, { recursive: true });

    const targetPath = path.resolve(companyDir, storedName);
    if (!targetPath.startsWith(companyDir + path.sep)) {
      return res.status(400).json({ error: "Invalid target path" });
    }

    fs.writeFileSync(targetPath, buffer);
    const url = `/api/storage/files/${encodeURIComponent(safeCompany)}/${encodeURIComponent(storedName)}`;
    return res.status(201).json({ url, storedName });
  });

  // Issue short-lived, file-scoped signed preview links for safe new-tab viewing
  app.post("/api/storage/preview-tokens", (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const rawUrls = req.body?.urls;
    if (!Array.isArray(rawUrls) || rawUrls.length > 250) {
      return res.status(400).json({ error: "Expected an array of up to 250 file URLs" });
    }

    const userSafeCompany = (user.companyId || "shared").replace(/[^a-zA-Z0-9_-]/g, "_");
    const signedMap: Record<string, string> = {};

    for (const item of rawUrls) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      const match = /^\/api\/storage\/files\/([a-zA-Z0-9._-]{1,128})\/([a-zA-Z0-9._-]{1,128})$/.exec(trimmed);
      if (!match) continue;
      const safeCompany = match[1];
      const safeFile = match[2];
      if (!SAFE_SEGMENT_REGEX.test(safeCompany) || !SAFE_SEGMENT_REGEX.test(safeFile)) continue;
      if (user.role !== "super_admin" && safeCompany !== userSafeCompany) continue;

      const token = signFilePreviewToken({
        uid: user.uid,
        company: safeCompany,
        file: safeFile,
      });
      signedMap[trimmed] = `${trimmed}?pt=${encodeURIComponent(token)}`;
    }

    return res.json({ urls: signedMap });
  });

  app.get("/api/storage/files/:company/:file", (req, res) => {
    const safeCompany = String(req.params.company || "");
    const safeFile = String(req.params.file || "");
    if (!SAFE_SEGMENT_REGEX.test(safeCompany) || !SAFE_SEGMENT_REGEX.test(safeFile)) {
      return res.status(400).json({ error: "Invalid file path" });
    }

    const previewToken = typeof req.query.pt === "string" ? req.query.pt : "";
    const verifiedPreview = previewToken
      ? verifyFilePreviewToken(previewToken, safeCompany, safeFile)
      : null;

    if (!verifiedPreview) {
      const user = resolveAuthenticatedUser(req);
      if (!user) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const userSafeCompany = (user.companyId || "shared").replace(/[^a-zA-Z0-9_-]/g, "_");
      if (user.role !== "super_admin" && safeCompany !== userSafeCompany) {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    const targetPath = path.resolve(UPLOADS_DIR, safeCompany, safeFile);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: "File not found" });
    }

    const ext = path.extname(safeFile).toLowerCase();
    res.setHeader("Content-Type", MIME_MAP[ext] || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${safeFile.replace(/["\\\r\n]/g, "_")}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=1800");
    return res.sendFile(targetPath);
  });
}
