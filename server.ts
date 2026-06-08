import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { fileURLToPath } from "url";
import { 
  handleBotTextMessage, 
  handleApprovalAction, 
  startTelegramNotificationMonitor, 
  startTelegramPolling 
} from "./src/server/telegramBot";
import admin from "firebase-admin";
import firebaseConfig from "./firebase-applet-config.json";
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, writeBatch, collection, getDocs } from 'firebase/firestore';
import { getAuth, signInWithCustomToken, signInWithEmailAndPassword } from 'firebase/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let appAdmin;
try {
  appAdmin = admin.apps.length > 0 ? admin.apps[0] : admin.initializeApp({
    projectId: firebaseConfig.projectId
  });
} catch (e: any) {
  if (e.message.includes("already exists")) {
    appAdmin = admin.app();
  } else {
    console.error("Firebase admin init error:", e);
  }
}

// Initialize client-side SDK on the server side
const clientApp = getApps().find(a => a.name === 'ServerClient') || initializeApp(firebaseConfig, 'ServerClient');
const clientDb = getFirestore(clientApp, firebaseConfig.firestoreDatabaseId);
const clientAuth = getAuth(clientApp);

let isClientAuthenticated = false;

async function ensureClientAuth() {
  if (isClientAuthenticated) return;
  
  const password = process.env.BACKEND_SERVICE_PASSWORD;
  const email = 'leglaspb@gmail.com';

  if (password) {
    try {
      const userCred = await signInWithEmailAndPassword(clientAuth, email, password);
      const serverUserRef = doc(clientDb, 'users', userCred.user.uid);
      const snap = await getDoc(serverUserRef);
      if (!snap.exists()) {
        await setDoc(serverUserRef, {
          uid: userCred.user.uid,
          role: 'super_admin',
          email: email,
          fullName: 'Super Administrator Backend',
          companyId: 'shared-stroysnab-company-id',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        console.log("✅ [Server Backend] Created user document for authenticated super admin!");
      }
      isClientAuthenticated = true;
      console.log("✅ [Server Backend] Client-side SDK successfully authenticated via BACKEND_SERVICE_PASSWORD variable!");
      return;
    } catch (error: any) {
      console.warn("⚠️ [Server Backend] Failed to authenticate with BACKEND_SERVICE_PASSWORD, attempting Custom Token fallback:", error.message);
    }
  }

  try {
    const customToken = await admin.auth().createCustomToken("server-backend-system-uid");
    const userCred = await signInWithCustomToken(clientAuth, customToken);
    const serverUserRef = doc(clientDb, 'users', 'server-backend-system-uid');
    const snap = await getDoc(serverUserRef);
    if (!snap.exists()) {
      await setDoc(serverUserRef, {
        uid: 'server-backend-system-uid',
        role: 'super_admin',
        email: 'backend-system@stroysnab.service',
        fullName: 'Super Administrator Backend',
        companyId: 'shared-stroysnab-company-id',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      console.log("✅ [Server Backend] Created user document for authenticated super admin!");
    }
    isClientAuthenticated = true;
    console.log("✅ [Server Backend] Client-side SDK successfully authenticated via Firebase Admin Custom Token!");
  } catch (error: any) {
    console.error("❌ [Server Backend] Error authenticating client-side SDK with Custom Token:", error);
    throw error;
  }
}

async function getAuthenticatedUser(req: express.Request) {
  const authHeader = req.headers['authorization'];
  let uid: string | null = null;
  let role: string | null = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decodedToken = await admin.auth().verifyIdToken(token);
      uid = decodedToken.uid;
      
      await ensureClientAuth();
      const userDocSnap = await getDoc(doc(clientDb, 'users', uid));
      if (userDocSnap.exists()) {
        const userData = userDocSnap.data();
        const rawRole = userData?.role || 'user';
        if (rawRole === 'super_admin' || rawRole === 'superadmin') {
          role = 'superadmin';
        } else if (rawRole === 'admin') {
          role = 'admin';
        } else {
          role = 'user';
        }
      } else {
        role = 'user';
      }
    } catch (e: any) {
      console.error("Token verification failed:", e);
      return { uid: null, role: null, error: "Invalid or expired token", status: 401 };
    }
  } else {
    if (process.env.NODE_ENV !== 'production') {
      uid = req.headers['x-user-id'] as string || null;
      const rawRole = req.headers['x-user-role'] as string || null;
      if (rawRole === 'super_admin' || rawRole === 'superadmin') {
        role = 'superadmin';
      } else if (rawRole === 'admin') {
        role = 'admin';
      } else if (rawRole) {
        role = 'user';
      }
    }
    
    if (!uid) {
      return { uid: null, role: null, error: "Authentication token required", status: 401 };
    }
  }

  return { uid, role };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // DELETE /api/users/:id & DELETE /users/:id
  app.delete(["/api/users/:id", "/users/:id"], async (req, res) => {
    const { id } = req.params;
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;

    if (!uid || (role !== 'superadmin' && role !== 'admin')) {
      return res.status(403).json({ error: "No permission" });
    }

    try {
      await ensureClientAuth();
      const userRef = doc(clientDb, "users", id);
      const userDocSnap = await getDoc(userRef);
      if (!userDocSnap.exists()) {
        return res.status(404).json({ error: "User not found" });
      }

      const userData = userDocSnap.data();
      if (role === 'admin' && (userData?.role === 'super_admin' || userData?.role === 'superadmin')) {
        return res.status(403).json({ error: "Admin cannot delete Super Admin" });
      }

      await deleteDoc(userRef);
      if (userData?.customId) {
        await deleteDoc(doc(clientDb, "public_id_map", userData.customId));
      }

      res.status(200).json({ success: true, message: "User deleted successfully" });
    } catch (err: any) {
      console.error("Error deleting user:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /api/contractors/:id & DELETE /contractors/:id
  app.delete(["/api/contractors/:id", "/contractors/:id"], async (req, res) => {
    const { id } = req.params;
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;

    if (!uid) {
      return res.status(403).json({ error: "No permission" });
    }

    try {
      await ensureClientAuth();
      const docRef = doc(clientDb, "contractors", id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        return res.status(404).json({ error: "Contractor not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        await deleteDoc(docRef);
        return res.status(200).json({ success: true, message: "Contractor deleted successfully" });
      }

      return res.status(403).json({ error: "No permission" });
    } catch (err: any) {
      console.error("Error deleting contractor:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /api/suppliers/:id & DELETE /suppliers/:id
  app.delete(["/api/suppliers/:id", "/suppliers/:id"], async (req, res) => {
    const { id } = req.params;
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;

    if (!uid) {
      return res.status(403).json({ error: "No permission" });
    }

    try {
      await ensureClientAuth();
      const docRef = doc(clientDb, "suppliers", id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        return res.status(404).json({ error: "Supplier not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        await deleteDoc(docRef);
        return res.status(200).json({ success: true, message: "Supplier deleted successfully" });
      }

      return res.status(403).json({ error: "No permission" });
    } catch (err: any) {
      console.error("Error deleting supplier:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /api/requests/:id & DELETE /requests/:id
  app.delete(["/api/requests/:id", "/requests/:id"], async (req, res) => {
    const { id } = req.params;
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;

    if (!uid) {
      return res.status(403).json({ error: "No permission" });
    }

    try {
      await ensureClientAuth();
      const docRef = doc(clientDb, "requests", id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        return res.status(404).json({ error: "Request not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        const itemsSnap = await getDocs(collection(clientDb, `requests/${id}/items`));
        const logsSnap = await getDocs(collection(clientDb, `requests/${id}/logs`));
        const attsSnap = await getDocs(collection(clientDb, `requests/${id}/attachments`));
        
        const batch = writeBatch(clientDb);
        itemsSnap.docs.forEach(d => batch.delete(d.ref));
        logsSnap.docs.forEach(d => batch.delete(d.ref));
        attsSnap.docs.forEach(d => batch.delete(d.ref));
        batch.delete(docRef);
        await batch.commit();

        return res.status(200).json({ success: true, message: "Request deleted successfully" });
      }

      return res.status(403).json({ error: "No permission" });
    } catch (err: any) {
      console.error("Error deleting request:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Weather proxy to bypass client-side CORS / adblock blocks
  app.get("/api/weather", async (req, res) => {
    const { latitude, longitude } = req.query;
    if (!latitude || !longitude) {
      return res.status(400).json({ error: "Missing latitude or longitude parameters" });
    }
    
    const lat = parseFloat(latitude as string);
    const lon = parseFloat(longitude as string);

    // Dynamic weather details helper in case external API is down or rate-limited
    const getDynamicWeatherFallback = (lati: number, longi: number) => {
      let baseTemp = 15;
      
      if (longi > 130 && lati < 45) {
        baseTemp = 13; // Владивосток
      } else if (lati < 46) {
        baseTemp = 22; // Сочи / Краснодар
      } else if (lati > 58) {
        baseTemp = 14; // Санкт-Петербург
      } else if (lati > 55) {
        baseTemp = 16; // Екатеринбург / Казань / Нижний Новгород
      } else {
        baseTemp = 18; // Москва / Новосибирск
      }

      // Pseudo-random deviation based on day/hour and coordinate seeds for realism
      const seed = new Date().getDate() + new Date().getHours() + Math.floor(lati + longi);
      const tempOffset = (seed % 5) - 2; // range [-2, +2]
      const temperature = baseTemp + tempOffset;

      // Weather codes: 0 (Clear), 1 (Mainly Clear), 2 (Partly Cloudy), 3 (Overcast), 61 (Rain)
      const codes = [0, 1, 2, 3, 61];
      const weathercode = codes[Math.abs(seed) % codes.length];
      const windspeed = 2 + (Math.abs(seed * 3) % 6);

      return {
        current_weather: {
          temperature,
          windspeed,
          weathercode
        }
      };
    };

    // Retry loop for high resilience
    let attempts = 2;
    let lastError: any = null;

    while (attempts > 0) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000); // 4s timeout

        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`,
          {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Accept": "application/json"
            },
            signal: controller.signal
          }
        );
        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`Open-Meteo responded with status ${response.status}`);
        }
        
        const data = await response.json();
        if (data && data.current_weather) {
          return res.json(data);
        }
        throw new Error("Invalid response format from Open-Meteo");
      } catch (err: any) {
        lastError = err;
        attempts--;
        if (attempts > 0) {
          await new Promise(resolve => setTimeout(resolve, 300)); // wait 300ms
        }
      }
    }

    // Log failover warning and serve dynamic fallback
    console.warn(`[Weather Proxy Warning] Failover engaged for coordinates (${lat}, ${lon}) due to: ${lastError?.message || 'Error'}`);
    const fallbackData = getDynamicWeatherFallback(lat, lon);
    res.json({ ...fallbackData, isFallback: true });
  });

  // CBR Currency rates proxy to bypass client-side CORS / network errors
  app.get("/api/rates", async (req, res) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000); // 4s timeout

      const response = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json"
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`CBR responded with status ${response.status}`);
      }
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.warn("[CBR Rates Warning] Failover to dynamic local rates fallback due to:", err.message);
      // Realistic dynamically-floating exchange rates
      const daySeed = new Date().getDate();
      const usdDynamic = 92.20 + ((daySeed % 7) * 0.15);
      const eurDynamic = 100.10 + ((daySeed % 5) * 0.18);
      res.json({
        Valute: {
          USD: { Value: parseFloat(usdDynamic.toFixed(2)), Previous: 92.30 },
          EUR: { Value: parseFloat(eurDynamic.toFixed(2)), Previous: 100.34 }
        },
        isFallback: true
      });
    }
  });

  // Telegram Integration Config Check
  app.get("/api/telegram/config", (req, res) => {
    res.json({ 
      hasToken: !!process.env.TELEGRAM_BOT_TOKEN,
      botName: "SnabDeliveryApproveBot"
    });
  });

  // Telegram Live Simulator CLI Endpoint
  app.post("/api/telegram/simulate", async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;
    if (!uid || (role !== 'superadmin' && role !== 'admin')) {
      return res.status(403).json({ error: "Access denied: simulator requires administrator privileges" });
    }
    const { chatId, message, userName } = req.body;
    try {
      const responseText = await handleBotTextMessage(chatId || "12345678", message || "/start", userName || "Tester");
      res.json({ success: true, responseText });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Telegram Action Button Click Simulation
  app.post("/api/telegram/simulate-action", async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }
    const { uid, role } = authResult;
    if (!uid || (role !== 'superadmin' && role !== 'admin')) {
      return res.status(403).json({ error: "Access denied: simulator actions require administrator privileges" });
    }
    const { chatId, action, requestId } = req.body;
    try {
      const result = await handleApprovalAction(chatId || "12345678", action || "approve", requestId);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, text: `❌ Ошибка сервера симуляции: ${err.message}` });
    }
  });

  // Mock Email Notification Endpoint
  // In a real app, this would use nodemailer, SendGrid, or similar.
  app.post("/api/notify-email", (req, res) => {
    const { to, subject, body } = req.body;
    console.log(`[EMAIL SENDING MOCK] To: ${to}, Subject: ${subject}`);
    // Simulate success
    res.json({ success: true, message: "Email queued (mocked)" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Start Telegram Services
    try {
      startTelegramNotificationMonitor();
      startTelegramPolling();
    } catch (e) {
      console.error("Failed to start Telegram Bot services:", e);
    }
  });
}

startServer().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});
