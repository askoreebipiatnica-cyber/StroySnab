import fs from "fs";
import path from "path";
import { getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";

// Read public Firebase client config to obtain projectId for ID token verification.
// Token verification via verifyIdToken() requires only projectId and needs no IAM permissions.
let firebaseConfig: Record<string, string> = {};
try {
  let configPath = "./firebase-applet-config.json";
  if (!fs.existsSync(configPath)) {
    configPath = path.join(process.cwd(), "firebase-applet-config.json");
  }
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  }
} catch (configError) {
  console.error("[Firebase Admin] Could not load firebase-applet-config.json:", configError);
}

const appAdmin: App = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const authAdmin: Auth = getAuth(appAdmin);

export { appAdmin, authAdmin, firebaseConfig };
