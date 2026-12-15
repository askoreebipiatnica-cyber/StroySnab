import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  setLogLevel,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { toast } from 'react-hot-toast';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Silence benign Firestore console logs and clock skew warnings
setLogLevel('error');

const originalWarn = console.warn;
console.warn = function (...args) {
  if (args.some(arg => typeof arg === 'string' && arg.includes('Detected an update time that is in the future'))) {
    return;
  }
  originalWarn.apply(console, args);
};

const originalError = console.error;
console.error = function (...args) {
  if (args.some(arg => typeof arg === 'string' && arg.includes('Detected an update time that is in the future'))) {
    return;
  }
  originalError.apply(console, args);
};

let dbInstance;
try {
  // To enable robust offline capability, we must call initializeFirestore first
  // with persistentLocalCache configured. If it has already been initialized
  // (e.g. during dev/HMR), we fall back to getFirestore.
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);
export { doc, getDocFromServer };

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const message = error instanceof Error ? error.message : String(error);

  let userFriendlyMsg = 'Произошла ошибка при работе с базой данных';
  if (message.includes('permission') || message.includes('Missing or insufficient permissions')) {
    userFriendlyMsg = 'Недостаточно прав для выполнения этой операции';
  } else if (message.includes('unavailable') || message.includes('network') || message.includes('offline')) {
    userFriendlyMsg = 'База данных временно недоступна или нет соединения с интернетом';
  } else if (message.includes('requires an index')) {
    userFriendlyMsg = 'Выполняется индексация базы данных. Пожалуйста, повторите через минуту.';
  } else {
    userFriendlyMsg = `Ошибка: ${message}`;
  }

  try {
    toast.error(userFriendlyMsg, { id: 'firestore-toast-error' });
  } catch {
    // Ignore toast error outside React context
  }

  const errInfo: FirestoreErrorInfo = {
    error: message,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
