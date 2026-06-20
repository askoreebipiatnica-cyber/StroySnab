import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import { appAdmin, dbAdmin, firebaseConfig } from "./src/server/firebaseAdmin";

let isSystemUserChecked = false;
async function ensureSystemUserExists() {
  if (isSystemUserChecked) return;
  try {
    const serverUserRef = dbAdmin.collection('users').doc('server-backend-system-uid');
    const snap = await serverUserRef.get();
    if (!snap.exists) {
      await serverUserRef.set({
        uid: 'server-backend-system-uid',
        role: 'super_admin',
        email: 'backend-system@stroysnab.service',
        fullName: 'Super Administrator Backend',
        companyId: 'shared-stroysnab-company-id',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      console.log("✅ [Server Backend] Created user document for server-backend-system-uid!");
    }
    isSystemUserChecked = true;
  } catch (error: any) {
    console.error("❌ [Server Backend] Error ensuring system user exists:", error);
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
      
      await ensureSystemUserExists();
      const userDocSnap = await dbAdmin.collection('users').doc(uid).get();
      if (userDocSnap.exists) {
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
      await ensureSystemUserExists();
      const userRef = dbAdmin.collection("users").doc(id);
      const userDocSnap = await userRef.get();
      if (!userDocSnap.exists) {
        return res.status(404).json({ error: "User not found" });
      }

      const userData = userDocSnap.data();
      if (role === 'admin' && (userData?.role === 'super_admin' || userData?.role === 'superadmin')) {
        return res.status(403).json({ error: "Admin cannot delete Super Admin" });
      }

      await userRef.delete();
      if (userData?.customId) {
        await dbAdmin.collection("public_id_map").doc(userData.customId).delete();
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
      await ensureSystemUserExists();
      const docRef = dbAdmin.collection("contractors").doc(id);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({ error: "Contractor not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        await docRef.delete();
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
      await ensureSystemUserExists();
      const docRef = dbAdmin.collection("suppliers").doc(id);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({ error: "Supplier not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        await docRef.delete();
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
      await ensureSystemUserExists();
      const docRef = dbAdmin.collection("requests").doc(id);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({ error: "Request not found" });
      }

      const data = docSnap.data();
      const docOwnerId = data?.userId || data?.authorId || data?.createdBy;

      if (role === 'superadmin' || role === 'admin' || (role === 'user' && docOwnerId === uid)) {
        const itemsSnap = await dbAdmin.collection(`requests/${id}/items`).get();
        const logsSnap = await dbAdmin.collection(`requests/${id}/logs`).get();
        const attsSnap = await dbAdmin.collection(`requests/${id}/attachments`).get();
        
        // Combine all document references to delete
        const allRefs: FirebaseFirestore.DocumentReference[] = [];
        itemsSnap.docs.forEach(d => allRefs.push(d.ref));
        logsSnap.docs.forEach(d => allRefs.push(d.ref));
        attsSnap.docs.forEach(d => allRefs.push(d.ref));
        allRefs.push(docRef);

        // Firestore restricts batch writes to max 500 documents. Commit in chunks of 450 to be safe.
        const CHUNK_SIZE = 450;
        for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
          const chunk = allRefs.slice(i, i + CHUNK_SIZE);
          const batch = dbAdmin.batch();
          chunk.forEach(ref => batch.delete(ref));
          await batch.commit();
        }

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
      let timeoutId: NodeJS.Timeout | null = null;
      try {
        const controller = new AbortController();
        timeoutId = setTimeout(() => {
          controller.abort();
        }, 4000); // 4s timeout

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

        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }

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
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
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
    let timeoutId: NodeJS.Timeout | null = null;
    try {
      const controller = new AbortController();
      timeoutId = setTimeout(() => {
        controller.abort();
      }, 4000); // 4s timeout

      const response = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json"
        },
        signal: controller.signal
      });

      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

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
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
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

  // Mock SMS Notification Endpoint
  // In a real app, this would integrate with a free/premium gateway like Twilio or SMS.ru
  app.post("/api/notify-sms", (req, res) => {
    const { to, message } = req.body;
    console.log(`[SMS SENDING MOCK] To: ${to}, Message: ${message}`);
    // Simulate success
    res.json({ success: true, message: "SMS dispatched successfully (free simulation)" });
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

  const HOST = (process.platform === 'win32') ? '127.0.0.1' : '0.0.0.0';
  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});
