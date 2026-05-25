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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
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
