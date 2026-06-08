import fs from 'fs';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  query, 
  where, 
  limit, 
  getDocs, 
  getDoc, 
  updateDoc, 
  addDoc, 
  onSnapshot, 
  deleteField,
  setLogLevel,
  setDoc
} from 'firebase/firestore';
import {
  getAuth,
  signInWithCustomToken,
  signInWithEmailAndPassword
} from 'firebase/auth';
import admin from 'firebase-admin';

// Define Interface for Request
interface DirectRequest {
  id: string;
  requestNumber?: number | string;
  requestTitle?: string;
  projectName?: string;
  budgetCode?: string;
  authorName?: string;
  authorId?: string;
  companyId?: string;
  status?: string;
  pmApproved?: boolean;
  adminApproved?: boolean;
  pmApproverName?: string;
  adminApproverName?: string;
  pmApprovedAt?: string;
  adminApprovedAt?: string;
  [key: string]: any;
}

// Read firebase applet config to get database id and project id
let firebaseConfig: any = {};
try {
  firebaseConfig = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
} catch (configError) {
  console.error("Could not load firebase-applet-config.json:", configError);
}

let appAdmin;
try {
  appAdmin = admin.apps.length > 0 ? admin.apps[0] : admin.initializeApp({
    projectId: firebaseConfig.projectId
  });
} catch (e: any) {
  if (e.message.includes("already exists")) {
    appAdmin = admin.app();
  } else {
    console.error("Firebase admin init error in bot:", e);
  }
}

// Initialize standard client app under name 'Backend' to safely isolate from main client environment
const app = getApps().find(a => a.name === 'Backend') || initializeApp(firebaseConfig, 'Backend');
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const authInstance = getAuth(app);
setLogLevel('error');

let isBackendAuthenticated = false;

export async function ensureBackendAuthenticated() {
  if (isBackendAuthenticated) return;
  console.log("🔐 [Telegram Bot Backend] Аутентификация фоновой службы...");

  const password = process.env.BACKEND_SERVICE_PASSWORD;
  const email = 'leglaspb@gmail.com';

  if (password) {
    try {
      const userCredential = await signInWithEmailAndPassword(authInstance, email, password);
      console.log("✅ [Telegram Bot Backend] Служба успешно авторизована через BACKEND_SERVICE_PASSWORD!");
      
      const uid = userCredential.user.uid;
      const userDocRef = doc(db, 'users', uid);
      const userDocSnap = await getDoc(userDocRef);
      if (!userDocSnap.exists()) {
        console.log("📝 [Telegram Bot Backend] Документ службы в Firestore отсутствует. Создание...");
        await setDoc(userDocRef, {
          uid: uid,
          email: email,
          fullName: "Super Administrator Backend (TG)",
          role: "super_admin",
          companyId: "shared-stroysnab-company-id",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        console.log("✅ [Telegram Bot Backend] Документ службы успешно создан!");
      }
      isBackendAuthenticated = true;
      return;
    } catch (error: any) {
      console.warn("⚠️ [Telegram Bot Backend] Ошибка аутентификации по паролю, переход на Custom Token:", error.message);
    }
  }

  try {
    const customToken = await admin.auth().createCustomToken("server-backend-system-uid");
    const userCredential = await signInWithCustomToken(authInstance, customToken);
    console.log("✅ [Telegram Bot Backend] Служба успешно авторизована через Custom Token!");

    // Check if the user document exists in Firestore (in case it was deleted manually)
    const uid = userCredential.user.uid;
    const userDocRef = doc(db, 'users', uid);
    const userDocSnap = await getDoc(userDocRef);
    if (!userDocSnap.exists()) {
      console.log("📝 [Telegram Bot Backend] Документ службы в Firestore отсутствует. Создание...");
      await setDoc(userDocRef, {
        uid: uid,
        email: "backend-system@stroysnab.service",
        fullName: "Super Administrator Backend (TG)",
        role: "super_admin",
        companyId: "shared-stroysnab-company-id",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      console.log("✅ [Telegram Bot Backend] Документ службы успешно создан!");
    }
    isBackendAuthenticated = true;
  } catch (error: any) {
    console.error("❌ [Telegram Bot Backend] Ошибка авторизации:", error);
  }
}

// In-memory cache for notified pending requests to avoid spamming alerts
const notifiedStore = new Set<string>();

/**
 * Sends a message via the Telegram Bot API if configured
 */
async function sendRealTelegramMessage(chatId: string | number, text: string, replyMarkup?: any) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: replyMarkup
      })
    });
    const resData = await response.json();
    return resData.ok;
  } catch (err) {
    console.error(`Error sending real Telegram message to ${chatId}:`, err);
    return false;
  }
}

/**
 * Inline button click confirmation update for Telegram messages
 */
async function editRealTelegramMessage(chatId: string | number, messageId: number, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: 'Markdown'
      })
    });
    const resData = await response.json();
    return resData.ok;
  } catch (err) {
    console.error(`Error editing real Telegram message ${messageId}:`, err);
    return false;
  }
}

/**
 * Handles incoming text messages from bot updates (or simulator)
 * Returns the text reply to send back to the user
 */
export async function handleBotTextMessage(chatId: string | number, text: string, userName: string = 'User'): Promise<string> {
  const trimmed = text.trim();

  if (trimmed === '/start') {
    return `👋 *Привет, ${userName}!*

Я бот автоматического согласования заявок Снабжения.

Чтобы получать уведомления и согласовывать заявки прямо в мессенджере в реальном времени, привяжите свой аккаунт:
1. Зайдите в систему Снабжения с ПК.
2. Перейдите в раздел *Телеграм-интеграция* на Главной панели (Dashboard).
3. Нажмите *"Получить код привязки"*.
4. Введите сюда команду:
   \`/link TG-XXXXXX\` (где TG-XXXXXX — ваш уникальный код)

_После привязки мы сможем оперативно утверждать закупки в 1 клик!_`;
  }

  if (trimmed.startsWith('/link ')) {
    const code = trimmed.substring(6).toUpperCase().trim();
    if (!code) {
      return `❌ Пожалуйста, укажите код. Формат команды: \`/link TG-XXXXXX\``;
    }

    try {
      // Find user document in Firestore with this tgLinkCode
      const usersQuery = query(collection(db, 'users'), where('tgLinkCode', '==', code), limit(1));
      const usersSnap = await getDocs(usersQuery);

      if (usersSnap.empty) {
        return `❌ Истекший или неверный код привязки *${code}*.\nСгенерируйте новый код в Личном кабинете на Сайте и повторите попытку.`;
      }

      const userDoc = usersSnap.docs[0];
      const userData = userDoc.data();

      // Update user doc with telegramChatId and clean code
      await updateDoc(doc(db, 'users', userDoc.id), {
        telegramChatId: String(chatId),
        tgLinkCode: deleteField(),
        tgLinkCodeExpires: deleteField()
      });

      // Send greeting notification to confirm
      return `🎉 *Успешное сопряжение!*

Ваш Telegram-аккаунт успешно связан с профилем *${userData.fullName || 'Пользователь'}*.

*Роль в системе:* ${userData.role === 'admin' ? 'Администратор' : userData.isApprover ? 'Project Manager (Согласователь)' : 'Сотрудник Снабжения'}

_Теперь, когда наступит шаг вашей очереди согласования, я пришлю вам интерактивные кнопки!_`;
    } catch (err) {
      console.error("Firestore user search link error:", err);
      return `❌ Внутренняя ошибка сервера. Попробуйте еще раз позже.`;
    }
  }

  return `🤖 Я умный бот согласования. Для авторизации отправьте \`/link <ВАШ_КОД_С_САЙТА>\`.\nВведите \`/start\` для полной справки.`;
}

/**
 * Core approvals processing logic for callback updates (e.g. inline clicks or simulator action clicks)
 */
export async function handleApprovalAction(chatId: string | number, action: 'approve' | 'reject', requestId: string): Promise<{ success: boolean; text: string }> {
  try {
    // 1. Identify active user by telegramChatId
    const usersQuery = query(collection(db, 'users'), where('telegramChatId', '==', String(chatId)), limit(1));
    const usersSnap = await getDocs(usersQuery);

    if (usersSnap.empty) {
      return { success: false, text: `❌ Ошибка доступа: Ваш Telegram Chat ID (${chatId}) не привязан ни к одному аккаунту в Firestore.` };
    }

    const userDoc = usersSnap.docs[0];
    const userProfile = userDoc.data();
    const userId = userDoc.id;
    const userName = userProfile.fullName;

    // 2. Load Request data
    const reqRef = doc(db, 'requests', requestId);
    const reqSnap = await getDoc(reqRef);

    if (!reqSnap.exists()) {
      return { success: false, text: `❌ Ошибка: Заявка с ID *${requestId}* не найдена в базе данных.` };
    }

    const request = reqSnap.data() as DirectRequest;
    
    if (request.status === 'rejected') {
      return { success: false, text: `⚠️ Заявка №${request.requestNumber} уже отклонена ранее.` };
    }

    if (action === 'reject') {
      // Perform rejection
      await updateDoc(reqRef, {
        status: 'rejected'
      });

      // Write action audit log in Firestore
      await addDoc(collection(db, `requests/${requestId}/logs`), {
        userId,
        userName,
        action: 'отклонение',
        details: `Отклонено через Telegram-интерфейс (${userName})`,
        createdAt: new Date().toISOString()
      });

      // Notify the Author
      if (request.authorId) {
        await addDoc(collection(db, 'notifications'), {
          userId: request.authorId,
          title: `Заявка №${request.requestNumber} отклонена в Telegram`,
          message: `Заявка на материал "${request.requestTitle}" была отклонена. Действие совершил: ${userName}`,
          type: 'status_change',
          link: `/requests/${requestId}`,
          companyId: request.companyId,
          read: false,
          createdAt: new Date().toISOString()
        });
      }

      return { 
        success: true, 
        text: `❌ *Заявка №${request.requestNumber || '—'}* "${request.requestTitle || 'Без названия'}" была успешно *ОТКЛОНЕНА*.\nСтатус в БД: \`Отклонено\`\nИсполнитель: *${userName}*` 
      };
    }

    // Action is APPROVE
    const isAdmin = userProfile.role === 'admin' || userProfile.role === 'super_admin';
    const isPM = userProfile.isApprover || userProfile.role === 'super_admin';

    let updated = false;
    let pmApproved = request.pmApproved || false;
    let adminApproved = request.adminApproved || false;
    let updateFields: any = {};

    // PM Approval flow
    if (isPM && !pmApproved) {
      pmApproved = true;
      updateFields.pmApproved = true;
      updateFields.pmApproverName = `${userName} (TG Bot)`;
      updateFields.pmApprovedAt = new Date().toISOString();
      updated = true;

      await addDoc(collection(db, `requests/${requestId}/logs`), {
        userId,
        userName,
        action: 'согласование (ПМ)',
        details: `Одобрено ПМ через Telegram бота`,
        createdAt: new Date().toISOString()
      });
    }

    // Admin Approval flow
    if (isAdmin && !adminApproved) {
      adminApproved = true;
      updateFields.adminApproved = true;
      updateFields.adminApproverName = `${userName} (TG Bot)`;
      updateFields.adminApprovedAt = new Date().toISOString();
      updated = true;

      await addDoc(collection(db, `requests/${requestId}/logs`), {
        userId,
        userName,
        action: 'согласование (Админ)',
        details: `Одобрено Администратором через Telegram бота`,
        createdAt: new Date().toISOString()
      });
    }

    if (!updated) {
      return { 
        success: false, 
        text: `⚠️ У вас нет необходимых прав согласования или этот этап уже согласован.\nPM: ${pmApproved ? '✅' : '⏳'}, Admin: ${adminApproved ? '✅' : '⏳'}` 
      };
    }

    // Update Request status to 'approved' if both are now approved
    if (pmApproved && adminApproved) {
      updateFields.status = 'approved';
    } else {
      updateFields.status = 'pending';
    }

    await updateDoc(reqRef, updateFields);

    // Notify author on status updates
    if (request.authorId) {
      const finalStatusName = pmApproved && adminApproved ? 'Согласована' : 'На согласовании (Админ)';
      await addDoc(collection(db, 'notifications'), {
        userId: request.authorId,
        title: `Заявка №${request.requestNumber} согласована в Telegram`,
        message: `Новый этап согласования! Согласователь: ${userName}. Текущий статус: ${finalStatusName}`,
        type: 'status_change',
        link: `/requests/${requestId}`,
        companyId: request.companyId,
        read: false,
        createdAt: new Date().toISOString()
      });
    }

    const reportStatus = pmApproved && adminApproved 
      ? '✅ Утверждена (В работе)' 
      : `⏳ Ожидает следующего шага (${pmApproved ? 'Админ' : 'ПМ'})`;

    return {
      success: true,
      text: `✅ *Заявка №${request.requestNumber || '—'}* "${request.requestTitle || 'Без названия'}" успешно *ОДОБРЕНА* в Telegram!\n\nТекущие согласования:\n• PM: *Согласовано* (${userName} via Telegram)\n• Admin: *${adminApproved ? 'Согласовано' : 'Ожидает утверждения'}*\n\nИтоговый статус: \`${reportStatus}\``
    };

  } catch (err: any) {
    console.error("Error executing Telegram approval transition in Firestore:", err);
    return { success: false, text: `❌ Ошибка базы данных при согласовании: ${err.message}` };
  }
}

/**
 * Polling listener that alerts active managers when requests are pending approval
 */
export async function startTelegramNotificationMonitor() {
  console.log("⚡ [Telegram Bot Engine] Инициализация фоновой службы уведомлений...");
  
  await ensureBackendAuthenticated();
  
  // Real-time Firestore snapshot listener to identify pending requests automatically
  const pendingRequestsQuery = query(collection(db, 'requests'), where('status', '==', 'pending'));
  onSnapshot(pendingRequestsQuery, async (snapshot) => {
    if (snapshot.empty) return;

    const usersQuery = query(collection(db, 'users'), where('telegramChatId', '>=', ''));
    const usersCacheSnap = await getDocs(usersQuery);
    if (usersCacheSnap.empty) return;

    const linkedUsers = usersCacheSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

      snapshot.docs.forEach(async (doc) => {
        const reqId = doc.id;
        const request = doc.data() as DirectRequest;
        
        const pmApproved = request.pmApproved || false;
        const adminApproved = request.adminApproved || false;

        // Build unique cache key to avoid double-sending notifications
        const currentTargetKey = `${reqId}_pm:${pmApproved}_adm:${adminApproved}`;
        if (notifiedStore.has(currentTargetKey)) return;

        notifiedStore.add(currentTargetKey);

        // Determine who to notify
        linkedUsers.forEach(async (user: any) => {
          const isUserPM = user.isApprover || user.role === 'super_admin';
          const isUserAdmin = user.role === 'admin' || user.role === 'super_admin';
          const chatId = user.telegramChatId;

          if (!chatId) return;

          let shouldNotify = false;
          let roleLabel = '';

          if (!pmApproved && isUserPM) {
            shouldNotify = true;
            roleLabel = 'Project Manager (PM)';
          } else if (pmApproved && !adminApproved && isUserAdmin) {
            shouldNotify = true;
            roleLabel = 'Администратор (Admin)';
          }

          if (shouldNotify) {
            const messageText = `🔔 *Новая заявка на согласование (${roleLabel})!*

*Заявка №:* ${request.requestNumber || '—'}
*Название:* ${request.requestTitle || 'Без названия'}
*Проект:* ${request.projectName || '—'}
*Шифр бюджета:* ${request.budgetCode || '—'}
*Автор заявки:* ${request.authorName || '—'}
*Текущие согласования:*
• PM (Согласователь): ${pmApproved ? '✅ Согласовано' : '⏳ Ожидает'}
• Admin (Снабжение): ${adminApproved ? '✅ Согласовано' : '⏳ Ожидает'}

Примите решение мгновенно с помощью кнопок ниже:`;

            const inlineKeyboard = {
              inline_keyboard: [
                [
                  { text: '✅ Одобрить', callback_data: `approve_${reqId}` },
                  { text: '❌ Отклонить', callback_data: `reject_${reqId}` }
                ]
              ]
            };

            // Dispatch to real Telegram if configured
            await sendRealTelegramMessage(chatId, messageText, inlineKeyboard);
          }
        });
      });
    }, (error) => {
      console.error("Error in Telegram request monitor snapshot listener:", error);
    });
}

/**
 * Background Long Polling engine to process real Telegram transactions when active
 */
let lastOffset = 0;
export function startTelegramPolling() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log("⚠️ [Telegram Bot] Токен TELEGRAM_BOT_TOKEN не задан. Реальный бот выключен. Обслуживание ведется во встроенном симуляторе.");
    return;
  }

  console.log("🚀 [Telegram Bot] Токен найден. Запуск фонового Long Polling...");

  setInterval(async () => {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${lastOffset}&timeout=2`, {
        method: 'GET'
      });
      const data = await response.json();
      if (!data.ok || !data.result || data.result.length === 0) return;

      for (const update of data.result) {
        lastOffset = update.update_id + 1;

        // 1. Text message
        if (update.message && update.message.text) {
          const chatId = update.message.chat.id;
          const text = update.message.text;
          const senderName = update.message.chat.first_name || update.message.chat.username || 'User';

          const replyText = await handleBotTextMessage(chatId, text, senderName);
          await sendRealTelegramMessage(chatId, replyText);
        }

        // 2. Callback inline button clicks
        if (update.callback_query) {
          const callbackQuery = update.callback_query;
          const chatId = callbackQuery.message.chat.id;
          const messageId = callbackQuery.message.message_id;
          const dataPayload = callbackQuery.data;

          let action: 'approve' | 'reject' | null = null;
          let reqId = '';

          if (dataPayload.startsWith('approve_')) {
            action = 'approve';
            reqId = dataPayload.substring(8);
          } else if (dataPayload.startsWith('reject_')) {
            action = 'reject';
            reqId = dataPayload.substring(7);
          }

          if (action && reqId) {
            const result = await handleApprovalAction(chatId, action, reqId);
            
            // Edit original message text to display outcome directly
            await editRealTelegramMessage(chatId, messageId, result.text);

            // Acknowledge the click to Telegram client
            await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                callback_query_id: callbackQuery.id,
                text: result.success ? 'Действие выполнено!' : 'Ошибка действия'
              })
            });
          }
        }
      }
    } catch (pollErr) {
      console.error("Error in Telegram Polling loop iteration:", pollErr);
    }
  }, 3500);
}
