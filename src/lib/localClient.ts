import { toast } from 'react-hot-toast';

// ============================================================================
// Local Self-Hosted Client SDK (SQLite Backend + Bearer Auth + SSE + Storage)
// Replaces Firebase Auth, Firestore, and Storage with zero cloud dependencies
// ============================================================================

export interface LocalUser {
  uid: string;
  email: string | null;
  displayName?: string | null;
  emailVerified?: boolean;
  isAnonymous?: boolean;
  tenantId?: string | null;
  providerData?: Array<{ providerId: string; email: string | null }>;
  role?: string;
  companyId?: string;
  getIdToken: () => Promise<string>;
}

export interface LocalAuthInstance {
  currentUser: LocalUser | null;
  signOut: () => Promise<void>;
}

export interface LocalDbInstance {
  readonly kind: 'local-sqlite';
}

export interface LocalStorageInstance {
  readonly kind: 'local-storage';
}

export interface DocRef {
  readonly __kind: 'doc';
  readonly collectionPath: string;
  readonly id: string;
  readonly path: string;
}

export interface CollectionRef {
  readonly __kind: 'collection';
  readonly collectionPath: string;
  readonly isCollectionGroup?: boolean;
}

export interface QueryConstraint {
  readonly __constraint: 'where' | 'orderBy' | 'limit';
  readonly field?: string;
  readonly op?: string;
  readonly value?: any;
  readonly direction?: 'asc' | 'desc';
  readonly limitCount?: number;
}

export interface QueryRef {
  readonly __kind: 'query';
  readonly collectionPath: string;
  readonly isCollectionGroup?: boolean;
  readonly filters: Array<{ field: string; op: string; value: any }>;
  readonly orderBy: Array<{ field: string; direction: 'asc' | 'desc' }>;
  readonly limit?: number;
}

export interface DocSnapshot {
  readonly id: string;
  readonly ref: DocRef;
  exists: () => boolean;
  data: () => Record<string, any> | undefined;
  get: (fieldPath: string) => any;
}

export interface QueryDocSnapshot {
  readonly id: string;
  readonly ref: DocRef;
  exists: () => true;
  data: () => Record<string, any>;
  get: (fieldPath: string) => any;
}

export interface QuerySnapshot {
  readonly docs: QueryDocSnapshot[];
  readonly empty: boolean;
  readonly size: number;
  forEach: (cb: (doc: QueryDocSnapshot) => void) => void;
}

export interface StorageRef {
  readonly __kind: 'storageRef';
  readonly fullPath: string;
  readonly name: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

// ============================================================================
// In-Memory Auth State & SSE Connection (Token NEVER stored in localStorage!)
// ============================================================================

let memoryToken: string | null = null;
let currentUserState: LocalUser | null = null;
let authBootstrapped = false;
let authBootstrapPromise: Promise<void> | null = null;
const authListeners = new Set<(user: LocalUser | null) => void>();

type SseListener = (event: { collectionPath: string; docId: string; companyId: string }) => void;
const sseListeners = new Set<SseListener>();
let sseSource: EventSource | null = null;

function makeLocalUser(raw: {
  uid: string;
  email: string | null;
  displayName?: string | null;
  role?: string;
  companyId?: string;
}): LocalUser {
  return {
    uid: raw.uid,
    email: raw.email,
    displayName: raw.displayName || null,
    emailVerified: true,
    isAnonymous: false,
    tenantId: raw.companyId || null,
    providerData: [{ providerId: 'password', email: raw.email }],
    role: raw.role,
    companyId: raw.companyId,
    getIdToken: async () => memoryToken || '',
  };
}

function connectSse(): void {
  if (typeof window === 'undefined' || !currentUserState) return;
  if (sseSource) return;

  try {
    sseSource = new EventSource('/api/db/events', { withCredentials: true });
    sseSource.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (parsed && parsed.collectionPath) {
          sseListeners.forEach((fn) => fn(parsed));
        }
      } catch {
        // Ignore heartbeat / malformed frames
      }
    };
    sseSource.onerror = () => {
      // Browser EventSource handles auto-reconnect cleanly
    };
  } catch {
    // Ignore SSE errors in unsupported environments
  }
}

function disconnectSse(): void {
  if (sseSource) {
    sseSource.close();
    sseSource = null;
  }
}

function notifyAuthListeners(): void {
  auth.currentUser = currentUserState;
  if (currentUserState) {
    connectSse();
  } else {
    disconnectSse();
  }
  authListeners.forEach((cb) => {
    try {
      cb(currentUserState);
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
}

async function apiRequest<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(payload?.error || `Request failed (${res.status})`);
    err.code = payload?.code || (res.status === 403 ? 'permission-denied' : 'local/error');
    err.status = res.status;
    throw err;
  }
  return payload as T;
}

async function ensureAuthBootstrapped(): Promise<void> {
  if (authBootstrapped) return;
  if (!authBootstrapPromise) {
    authBootstrapPromise = (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.user && data?.token) {
            memoryToken = data.token;
            currentUserState = makeLocalUser(data.user);
          } else {
            memoryToken = null;
            currentUserState = null;
          }
        }
      } catch {
        memoryToken = null;
        currentUserState = null;
      } finally {
        authBootstrapped = true;
        auth.currentUser = currentUserState;
        if (currentUserState) {
          connectSse();
        }
      }
    })();
  }
  await authBootstrapPromise;
}

// ============================================================================
// Auth API
// ============================================================================

export const auth: LocalAuthInstance = {
  currentUser: null,
  async signOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local sign-out even if server unreachable
    }
    memoryToken = null;
    currentUserState = null;
    notifyAuthListeners();
  },
};

export const db: LocalDbInstance = { kind: 'local-sqlite' };
export const storage: LocalStorageInstance = { kind: 'local-storage' };

export function onAuthStateChanged(
  _authInst: LocalAuthInstance,
  callback: (user: LocalUser | null) => void
): () => void {
  authListeners.add(callback);
  void ensureAuthBootstrapped().then(() => {
    if (authListeners.has(callback)) {
      callback(currentUserState);
    }
  });
  return () => {
    authListeners.delete(callback);
  };
}

export async function signInWithEmailAndPassword(
  _authInst: LocalAuthInstance,
  email: string,
  password: string
): Promise<{ user: LocalUser }> {
  const data = await apiRequest<{ user: any; token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  memoryToken = data.token;
  currentUserState = makeLocalUser(data.user);
  authBootstrapped = true;
  notifyAuthListeners();
  return { user: currentUserState };
}

export async function createUserWithEmailAndPassword(
  _authInst: LocalAuthInstance,
  email: string,
  password: string
): Promise<{ user: LocalUser; isFirstAccount?: boolean }> {
  const data = await apiRequest<{ user: any; token: string; isFirstAccount?: boolean }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }
  );
  memoryToken = data.token;
  currentUserState = makeLocalUser(data.user);
  authBootstrapped = true;
  notifyAuthListeners();
  return { user: currentUserState, isFirstAccount: data.isFirstAccount };
}

export async function createEmployeeAccount(params: {
  email: string;
  password: string;
  role: string;
  companyId: string;
  customId?: string;
}): Promise<{ uid: string; email: string }> {
  const data = await apiRequest<{ user: { uid: string; email: string } }>('/api/auth/create-user', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return data.user;
}

export async function signOut(_authInst?: LocalAuthInstance): Promise<void> {
  await auth.signOut();
}

// ============================================================================
// Document & Query API (SQLite-backed)
// ============================================================================

export function collection(_db: LocalDbInstance | DocRef, ...segments: string[]): CollectionRef {
  const base = (_db as DocRef).__kind === 'doc' ? (_db as DocRef).path : '';
  const all = [base, ...segments]
    .join('/')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('/');
  return { __kind: 'collection', collectionPath: all };
}

export function collectionGroup(_db: LocalDbInstance, collectionId: string): CollectionRef {
  return { __kind: 'collection', collectionPath: collectionId.trim(), isCollectionGroup: true };
}

export function doc(
  parent: LocalDbInstance | CollectionRef,
  ...segments: string[]
): DocRef {
  if ((parent as CollectionRef).__kind === 'collection') {
    const colRef = parent as CollectionRef;
    const id = segments[0] || crypto.randomUUID();
    return {
      __kind: 'doc',
      collectionPath: colRef.collectionPath,
      id,
      path: `${colRef.collectionPath}/${id}`,
    };
  }

  const all = segments
    .join('/')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (all.length === 1) {
    const id = crypto.randomUUID();
    return {
      __kind: 'doc',
      collectionPath: all[0],
      id,
      path: `${all[0]}/${id}`,
    };
  }

  const id = all[all.length - 1];
  const colPath = all.slice(0, -1).join('/');
  return {
    __kind: 'doc',
    collectionPath: colPath,
    id,
    path: `${colPath}/${id}`,
  };
}

export function where(field: string, op: string, value: any): QueryConstraint {
  return { __constraint: 'where', field, op, value };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): QueryConstraint {
  return { __constraint: 'orderBy', field, direction };
}

export function limit(limitCount: number): QueryConstraint {
  return { __constraint: 'limit', limitCount };
}

export function query(
  target: CollectionRef | QueryRef,
  ...constraints: QueryConstraint[]
): QueryRef {
  const baseFilters = target.__kind === 'query' ? [...target.filters] : [];
  const baseOrder = target.__kind === 'query' ? [...target.orderBy] : [];
  let baseLimit = target.__kind === 'query' ? target.limit : undefined;

  for (const c of constraints) {
    if (!c) continue;
    if (c.__constraint === 'where' && c.field && c.op) {
      baseFilters.push({ field: c.field, op: c.op, value: c.value });
    } else if (c.__constraint === 'orderBy' && c.field) {
      baseOrder.push({ field: c.field, direction: c.direction || 'asc' });
    } else if (c.__constraint === 'limit' && typeof c.limitCount === 'number') {
      baseLimit = c.limitCount;
    }
  }

  return {
    __kind: 'query',
    collectionPath: target.collectionPath,
    isCollectionGroup: target.isCollectionGroup,
    filters: baseFilters,
    orderBy: baseOrder,
    limit: baseLimit,
  };
}

function readFieldPath(data: Record<string, any> | undefined, fieldPath: string): any {
  if (!data) return undefined;
  const parts = fieldPath.split('.');
  let cur: any = data;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

export async function getDoc(refObj: DocRef): Promise<DocSnapshot> {
  const qs = new URLSearchParams({
    collection: refObj.collectionPath,
    id: refObj.id,
  });
  const res = await apiRequest<{ exists: boolean; id: string; data: Record<string, any> | null }>(
    `/api/db/doc?${qs.toString()}`
  );
  const resolvedData = res.exists && res.data ? res.data : undefined;
  return {
    id: res.id || refObj.id,
    ref: refObj,
    exists: () => Boolean(resolvedData),
    data: () => resolvedData,
    get: (fieldPath: string) => readFieldPath(resolvedData, fieldPath),
  };
}

export const getDocFromServer = getDoc;

export async function getDocs(target: CollectionRef | QueryRef): Promise<QuerySnapshot> {
  const q = target.__kind === 'query' ? target : query(target);
  const res = await apiRequest<{
    docs: Array<{ id: string; collectionPath: string; data: Record<string, any> }>;
  }>('/api/db/query', {
    method: 'POST',
    body: JSON.stringify({
      collectionPath: q.collectionPath,
      isCollectionGroup: q.isCollectionGroup,
      filters: q.filters,
      orderBy: q.orderBy,
      limit: q.limit,
    }),
  });

  const docs: QueryDocSnapshot[] = (res.docs || []).map((item) => {
    const itemRef: DocRef = {
      __kind: 'doc',
      collectionPath: item.collectionPath || q.collectionPath,
      id: item.id,
      path: `${item.collectionPath || q.collectionPath}/${item.id}`,
    };
    return {
      id: item.id,
      ref: itemRef,
      exists: () => true as const,
      data: () => item.data,
      get: (fieldPath: string) => readFieldPath(item.data, fieldPath),
    };
  });

  return {
    docs,
    empty: docs.length === 0,
    size: docs.length,
    forEach: (cb) => docs.forEach(cb),
  };
}

export async function getCountFromServer(
  target: CollectionRef | QueryRef
): Promise<{ data: () => { count: number } }> {
  const snap = await getDocs(target);
  return { data: () => ({ count: snap.size }) };
}

export async function setDoc(
  refObj: DocRef,
  data: Record<string, any>,
  options?: { merge?: boolean }
): Promise<void> {
  await apiRequest('/api/db/doc', {
    method: 'POST',
    body: JSON.stringify({
      collectionPath: refObj.collectionPath,
      docId: refObj.id,
      data,
      merge: Boolean(options?.merge),
      mode: 'set',
    }),
  });
}

export async function addDoc(
  colRef: CollectionRef,
  data: Record<string, any>
): Promise<DocRef> {
  const res = await apiRequest<{ id: string }>('/api/db/doc', {
    method: 'POST',
    body: JSON.stringify({
      collectionPath: colRef.collectionPath,
      data,
      mode: 'set',
    }),
  });
  return doc(colRef, res.id);
}

export async function updateDoc(
  refObj: DocRef,
  data: Record<string, any>
): Promise<void> {
  await apiRequest('/api/db/doc', {
    method: 'POST',
    body: JSON.stringify({
      collectionPath: refObj.collectionPath,
      docId: refObj.id,
      data,
      mode: 'update',
    }),
  });
}

export async function deleteDoc(refObj: DocRef): Promise<void> {
  const qs = new URLSearchParams({
    collection: refObj.collectionPath,
    id: refObj.id,
  });
  await apiRequest(`/api/db/doc?${qs.toString()}`, {
    method: 'DELETE',
  });
}

export function writeBatch(_db: LocalDbInstance) {
  const ops: Array<{
    type: 'set' | 'update' | 'delete';
    collectionPath: string;
    docId: string;
    data?: Record<string, any>;
    merge?: boolean;
  }> = [];

  return {
    set(refObj: DocRef, data: Record<string, any>, options?: { merge?: boolean }) {
      ops.push({
        type: 'set',
        collectionPath: refObj.collectionPath,
        docId: refObj.id,
        data,
        merge: Boolean(options?.merge),
      });
    },
    update(refObj: DocRef, data: Record<string, any>) {
      ops.push({
        type: 'update',
        collectionPath: refObj.collectionPath,
        docId: refObj.id,
        data,
      });
    },
    delete(refObj: DocRef) {
      ops.push({
        type: 'delete',
        collectionPath: refObj.collectionPath,
        docId: refObj.id,
      });
    },
    async commit() {
      if (ops.length === 0) return;
      await apiRequest('/api/db/batch', {
        method: 'POST',
        body: JSON.stringify({ ops }),
      });
    },
  };
}

// Reactive live listener backed by SSE + initial fetch
export function onSnapshot(
  target: DocRef | CollectionRef | QueryRef,
  onNext: (snapshot: any) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  let pendingTimer: number | null = null;

  const runFetch = async () => {
    if (!active) return;
    try {
      if (target.__kind === 'doc') {
        const snap = await getDoc(target);
        if (active) onNext(snap);
      } else {
        const snap = await getDocs(target);
        if (active) onNext(snap);
      }
    } catch (err: any) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  void runFetch();

  const handleEvent: SseListener = (evt) => {
    if (!active) return;
    const isMatch =
      target.__kind === 'doc'
        ? evt.collectionPath === target.collectionPath && evt.docId === target.id
        : target.isCollectionGroup
        ? evt.collectionPath === target.collectionPath ||
          evt.collectionPath.endsWith(`/${target.collectionPath}`)
        : evt.collectionPath === target.collectionPath;

    if (!isMatch) return;

    // Debounce burst batch writes cleanly
    if (pendingTimer !== null) {
      window.clearTimeout(pendingTimer);
    }
    pendingTimer = window.setTimeout(() => {
      pendingTimer = null;
      void runFetch();
    }, 120);
  };

  sseListeners.add(handleEvent);
  return () => {
    active = false;
    if (pendingTimer !== null) {
      window.clearTimeout(pendingTimer);
    }
    sseListeners.delete(handleEvent);
  };
}

// ============================================================================
// Local File Storage API (Replaces Firebase Storage)
// ============================================================================

export function ref(_storage: LocalStorageInstance, filePath: string): StorageRef {
  const parts = filePath.split('/');
  return {
    __kind: 'storageRef',
    fullPath: filePath,
    name: parts[parts.length - 1] || 'file',
  };
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function uploadBytes(
  storageRef: StorageRef,
  file: Blob | File
): Promise<{ ref: StorageRef & { downloadUrl: string } }> {
  const contentBase64 = await fileToBase64(file);
  const filename = (file as File).name || storageRef.name || 'attachment.bin';
  const res = await apiRequest<{ url: string }>('/api/storage/upload', {
    method: 'POST',
    body: JSON.stringify({ filename, contentBase64 }),
  });

  return {
    ref: {
      ...storageRef,
      downloadUrl: res.url,
    },
  };
}

export async function getDownloadURL(
  storageRef: StorageRef & { downloadUrl?: string }
): Promise<string> {
  if (storageRef.downloadUrl) {
    return storageRef.downloadUrl;
  }
  return storageRef.fullPath;
}

// ============================================================================
// Error Handling Helper
// ============================================================================

export function handleDatabaseError(
  error: unknown,
  operationType: OperationType,
  pathStr: string | null
): never {
  const message = error instanceof Error ? error.message : String(error);

  let userFriendlyMsg = 'Произошла ошибка при работе с базой данных';
  if (message.includes('permission') || message.includes('Missing or insufficient permissions')) {
    userFriendlyMsg = 'Недостаточно прав для выполнения этой операции';
  } else if (message.includes('unavailable') || message.includes('network') || message.includes('Failed to fetch')) {
    userFriendlyMsg = 'Сервер временно недоступен или нет соединения с сетью';
  } else {
    userFriendlyMsg = `Ошибка: ${message}`;
  }

  try {
    toast.error(userFriendlyMsg, { id: 'db-toast-error' });
  } catch {
    // Ignore outside React tree
  }

  console.error('Database Error:', { operationType, path: pathStr, message });
  throw new Error(message);
}

// Backwards-compatible alias while modules migrate
export const handleFirestoreError = handleDatabaseError;
