import fs from "fs";
import path from "path";
import admin from "firebase-admin";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";

// Read firebase applet config to get database id and project id
let firebaseConfig: any = {};
try {
  let configPath = "./firebase-applet-config.json";
  if (!fs.existsSync(configPath)) {
    configPath = path.join(process.cwd(), "firebase-applet-config.json");
  }
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  }
} catch (configError) {
  console.error("Could not load firebase-applet-config.json:", configError);
}

const resolvedDirname = process.cwd();

let appAdmin: admin.app.App;
try {
  if (admin.apps.length > 0) {
    appAdmin = admin.apps[0]!;
  } else {
    let credential;

    // 1. Check if GOOGLE_APPLICATION_CREDENTIALS is set
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      if (fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
        try {
          credential = admin.credential.cert(process.env.GOOGLE_APPLICATION_CREDENTIALS);
          console.log(`🔑 [Firebase Admin] Loaded credentials from GOOGLE_APPLICATION_CREDENTIALS: ${process.env.GOOGLE_APPLICATION_CREDENTIALS}`);
        } catch (e) {
          console.warn("Could not load credentials from GOOGLE_APPLICATION_CREDENTIALS path:", e);
        }
      }
    }

    // 2. Check if local files exist
    if (!credential) {
      const serviceAccountPaths = [
        "./firebase-service-account.json",
        "./service-account.json",
        path.join(resolvedDirname, "firebase-service-account.json"),
        path.join(resolvedDirname, "service-account.json")
      ];
      for (const p of serviceAccountPaths) {
        if (fs.existsSync(p)) {
          try {
            credential = admin.credential.cert(JSON.parse(fs.readFileSync(p, "utf8")));
            console.log(`🔑 [Firebase Admin] Loaded service account from ${p}`);
            break;
          } catch (err) {
            console.error(`Error reading service account file from ${p}:`, err);
          }
        }
      }
    }

    // 3. Check env variable
    if (!credential && process.env.FIREBASE_SERVICE_ACCOUNT) {
      try {
        const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        credential = admin.credential.cert(sa);
        console.log("🔑 [Firebase Admin] Loaded service account from environment variable FIREBASE_SERVICE_ACCOUNT");
      } catch (err) {
        console.error("Error parsing FIREBASE_SERVICE_ACCOUNT env variable:", err);
      }
    }

    const initConfig: any = {
      projectId: firebaseConfig.projectId
    };
    if (credential) {
      initConfig.credential = credential;
    } else {
      console.warn("⚠️ [Firebase Admin] Ни один сервисный ключ не найден в локальных файлах / переменных окружения. Используется Application Default Credentials.");
    }

    appAdmin = admin.initializeApp(initConfig);
  }
} catch (e: any) {
  if (e.message?.includes("already exists")) {
    appAdmin = admin.app();
  } else {
    console.error("Firebase admin initialization error:", e);
    throw e;
  }
}

const dbAdmin = getAdminFirestore(appAdmin, firebaseConfig.firestoreDatabaseId || "(default)");

export { appAdmin, dbAdmin, firebaseConfig };
