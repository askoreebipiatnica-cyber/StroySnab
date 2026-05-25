import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  doc, 
  getDocFromServer, 
  setLogLevel 
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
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
  // To avoid internal 'getOrInitService' errors caused by HMR or double-initializing
  // we first check if Firestore has already been initialized on our app instance:
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
} catch (e) {
  try {
    dbInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    }, firebaseConfig.firestoreDatabaseId);
  } catch (initErr) {
    dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);
export { doc, getDocFromServer };
