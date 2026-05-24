import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore, doc, getDocFromServer, setLogLevel } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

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
  dbInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  }, firebaseConfig.firestoreDatabaseId);
} catch (e) {
  console.warn("Could not initialize firestore with persistent multi-tab cache, falling back to basic db", e);
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);
export { doc, getDocFromServer };
