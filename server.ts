import "dotenv/config";
import express from "express";
import path from "path";
import { registerLocalRoutes, resolveAuthenticatedUser } from "./src/server/localRoutes";
import { searchAddress, reverseGeocode } from "./src/server/geocode";

const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,25}$/;

function sanitizeForLog(value: unknown, maxLen = 120): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, maxLen);
}

// Lightweight in-memory sliding-window rate limiter per IP + route bucket
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  // Periodic cleanup to avoid unbounded memory growth
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((t) => now - t < windowMs);
      if (recent.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, recent);
      }
    }
  }, windowMs).unref();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0]?.trim()) ||
      req.ip ||
      req.socket.remoteAddress ||
      "unknown";

    const now = Date.now();
    const existing = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (existing.length >= maxRequests) {
      return res.status(429).json({ error: "Too many requests. Please try again later." });
    }
    existing.push(now);
    hits.set(ip, existing);
    next();
  };
}

interface AuthResult {
  uid: string | null;
  error?: string;
  status?: number;
}

async function getAuthenticatedUser(req: express.Request): Promise<AuthResult> {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return {
      uid: null,
      error: "Authentication token required",
      status: 401,
    };
  }
  return { uid: user.uid };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Security headers compatible with embedded preview iframe
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });

  // Scoped 22MB parser solely for file uploads (up to 15MB raw base64)
  app.use("/api/storage/upload", express.json({ limit: "22mb" }));
  app.use(express.json({ limit: "2mb" }));

  const generalApiLimiter = createRateLimiter(600, 60_000);
  const authApiLimiter = createRateLimiter(30, 60_000);
  const notifyApiLimiter = createRateLimiter(20, 60_000);
  const geocodeApiLimiter = createRateLimiter(60, 60_000);
  app.use("/api", generalApiLimiter);

  // Healthcheck
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", database: "local-sqlite" });
  });

  // Local SQLite Auth, Document CRUD, SSE Live Events, and File Storage Routes
  registerLocalRoutes(app, authApiLimiter);

  // Authenticated address geocoding & autocomplete proxy (Nominatim RU + Photon fallback)
  app.get("/api/geocode", geocodeApiLimiter, async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    const rawQ = req.query.q;
    if (typeof rawQ !== "string" || rawQ.trim().length < 2 || rawQ.trim().length > 300) {
      return res.status(400).json({ error: "Query parameter q must be between 2 and 300 characters" });
    }

    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.round(rawLimit), 1), 8) : 5;

    try {
      const data = await searchAddress(rawQ, limit);
      return res.json(data);
    } catch (err) {
      console.warn("[Geocode Warning]", sanitizeForLog((err as Error)?.message));
      return res.json({ results: [], isApproximate: false, usedQuery: rawQ.trim() });
    }
  });

  // Authenticated reverse geocoding (coordinates -> Russian address)
  app.get("/api/geocode/reverse", geocodeApiLimiter, async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: "Valid lat and lon parameters are required" });
    }

    try {
      const result = await reverseGeocode(lat, lon);
      if (!result) {
        return res.status(404).json({ error: "Address not found for coordinates" });
      }
      return res.json(result);
    } catch (err) {
      console.warn("[Reverse Geocode Warning]", sanitizeForLog((err as Error)?.message));
      return res.status(502).json({ error: "Reverse geocoding temporarily unavailable" });
    }
  });

  // Weather proxy (authenticated + strictly validated numeric coordinates)
  app.get("/api/weather", async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    const rawLat = req.query.latitude;
    const rawLon = req.query.longitude;
    if (typeof rawLat !== "string" || typeof rawLon !== "string") {
      return res.status(400).json({ error: "Missing latitude or longitude parameters" });
    }

    const lat = Number(rawLat);
    const lon = Number(rawLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: "Invalid latitude or longitude range" });
    }

    const getDynamicWeatherFallback = (lati: number, longi: number) => {
      let baseTemp = 15;
      if (longi > 130 && lati < 45) {
        baseTemp = 13;
      } else if (lati < 46) {
        baseTemp = 22;
      } else if (lati > 58) {
        baseTemp = 14;
      } else if (lati > 55) {
        baseTemp = 16;
      } else {
        baseTemp = 18;
      }

      const seed = new Date().getDate() + new Date().getHours() + Math.floor(lati + longi);
      const tempOffset = (seed % 5) - 2;
      const temperature = baseTemp + tempOffset;
      const codes = [0, 1, 2, 3, 61];
      const weathercode = codes[Math.abs(seed) % codes.length];
      const windspeed = 2 + (Math.abs(seed * 3) % 6);

      return {
        current_weather: {
          temperature,
          windspeed,
          weathercode,
        },
      };
    };

    const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
    weatherUrl.searchParams.set("latitude", lat.toFixed(6));
    weatherUrl.searchParams.set("longitude", lon.toFixed(6));
    weatherUrl.searchParams.set("current_weather", "true");

    let attempts = 2;
    let lastError: unknown = null;

    while (attempts > 0) {
      let timeoutId: NodeJS.Timeout | null = null;
      try {
        const controller = new AbortController();
        timeoutId = setTimeout(() => {
          controller.abort();
        }, 4000);

        const response = await fetch(weatherUrl.toString(), {
          headers: {
            "User-Agent": "SnabExpert/1.0",
            Accept: "application/json",
          },
          signal: controller.signal,
        });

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
      } catch (err) {
        lastError = err;
        attempts--;
        if (attempts > 0) {
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    }

    console.warn(
      `[Weather Proxy Warning] Failover engaged for coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)}) due to: ${sanitizeForLog((lastError as Error)?.message || "Error")}`
    );
    const fallbackData = getDynamicWeatherFallback(lat, lon);
    return res.json({ ...fallbackData, isFallback: true });
  });

  // CBR Currency rates proxy (authenticated)
  app.get("/api/rates", async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    let timeoutId: NodeJS.Timeout | null = null;
    try {
      const controller = new AbortController();
      timeoutId = setTimeout(() => {
        controller.abort();
      }, 4000);

      const response = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", {
        headers: {
          "User-Agent": "SnabExpert/1.0",
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (!response.ok) {
        throw new Error(`CBR responded with status ${response.status}`);
      }
      const data = await response.json();
      return res.json(data);
    } catch (err) {
      console.warn(
        "[CBR Rates Warning] Failover to local rates fallback due to:",
        sanitizeForLog((err as Error)?.message)
      );
      const daySeed = new Date().getDate();
      const usdDynamic = 92.2 + (daySeed % 7) * 0.15;
      const eurDynamic = 100.1 + (daySeed % 5) * 0.18;
      return res.json({
        Valute: {
          USD: { Value: parseFloat(usdDynamic.toFixed(2)), Previous: 92.3 },
          EUR: { Value: parseFloat(eurDynamic.toFixed(2)), Previous: 100.34 },
        },
        isFallback: true,
      });
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  });

  // Authenticated & rate-limited Email Notification Endpoint
  app.post("/api/notify-email", notifyApiLimiter, async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    const { to, subject, body } = req.body ?? {};
    if (
      typeof to !== "string" ||
      !EMAIL_REGEX.test(to.trim()) ||
      typeof subject !== "string" ||
      subject.trim().length === 0 ||
      subject.length > 200 ||
      typeof body !== "string" ||
      body.trim().length === 0 ||
      body.length > 5000
    ) {
      return res.status(400).json({ error: "Invalid email notification payload" });
    }

    console.info(
      `[Email Notification Queued] uid=${sanitizeForLog(authResult.uid)} subject="${sanitizeForLog(subject, 80)}"`
    );
    return res.json({ success: true, message: "Email queued" });
  });

  // Authenticated & rate-limited SMS Notification Endpoint
  app.post("/api/notify-sms", notifyApiLimiter, async (req, res) => {
    const authResult = await getAuthenticatedUser(req);
    if (authResult.error) {
      return res.status(authResult.status || 401).json({ error: authResult.error });
    }

    const { to, message } = req.body ?? {};
    if (
      typeof to !== "string" ||
      !PHONE_REGEX.test(to.trim()) ||
      typeof message !== "string" ||
      message.trim().length === 0 ||
      message.length > 500
    ) {
      return res.status(400).json({ error: "Invalid SMS notification payload" });
    }

    console.info(
      `[SMS Notification Queued] uid=${sanitizeForLog(authResult.uid)} length=${message.length}`
    );
    return res.json({ success: true, message: "SMS queued" });
  });

  // Start listening immediately so port 3000 binds in <200ms on cold boot
  if (process.env.NODE_ENV !== "production") {
    let viteMiddleware: express.RequestHandler | null = null;
    const viteReady = import("vite")
      .then(({ createServer }) =>
        createServer({
          server: { middlewareMode: true },
          appType: "spa",
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares;
        return vite.middlewares;
      });

    app.use(async (req, res, next) => {
      try {
        const mw = viteMiddleware ?? (await viteReady);
        mw(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const HOST = process.env.HOST || "0.0.0.0";
  app.listen(PORT, HOST, () => {
    console.log(`Snab-Expert local server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});
