import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

// Prompt explanation
console.log('--- НАЧАЛО ИМПОРТА БАЗЫ ДАННЫХ FIRESTORE ---');

const backupFilePath = path.join(process.cwd(), 'firestore_backup.json');
const serviceAccountPath = path.join(process.cwd(), 'service-account.json');

if (!fs.existsSync(backupFilePath)) {
  console.error(`Ошибка: Файл бэкапа не найден по пути: ${backupFilePath}`);
  process.exit(1);
}

if (!fs.existsSync(serviceAccountPath)) {
  console.error(`Ошибка: Пожалуйста, сохраните приватный ключ вашего нового Firebase проекта как "service-account.json" в этой папке.`);
  console.log('Как его получить: Firebase Console -> Project Settings -> Service Accounts -> Generate New Private Key.');
  process.exit(1);
}

// Read configuration & backup data
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
const backupData = JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));

// Initialize admin with the service account for target project
const appAdmin = admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = getFirestore(appAdmin);

async function restore() {
  for (const [colName, docs] of Object.entries(backupData)) {
    // 1. Guard against non-array metadata properties like "type", "version", etc.
    if (!Array.isArray(docs)) {
      console.log(`Пропуск не-коллекционного поля в бэкапе: "${colName}"`);
      continue;
    }

    console.log(`\nИмпорт коллекции: ${colName}...`);
    let count = 0;
    
    for (const docItem of docs) {
      if (!docItem || typeof docItem !== 'object') {
        continue;
      }

      const { _id, _data, _subcollections } = docItem;
      
      // 2. Guard against invalid doc format or missing ID
      if (!_id || typeof _id !== 'string' || !_data) {
        console.warn(`[Предупреждение] Пропущен невалидный документ в коллекции "${colName}":`, docItem);
        continue;
      }

      const docRef = db.collection(colName).doc(_id);
      await docRef.set(_data);
      count++;
      
      // 3. Robust guard to restore subcollections securely
      if (_subcollections && typeof _subcollections === 'object' && Object.keys(_subcollections).length > 0) {
        for (const [subName, subDocs] of Object.entries(_subcollections)) {
          if (!Array.isArray(subDocs)) continue;

          for (const subDoc of subDocs) {
            if (subDoc && typeof subDoc === 'object' && subDoc._id && typeof subDoc._id === 'string' && subDoc._data) {
              await docRef.collection(subName).doc(subDoc._id).set(subDoc._data);
            }
          }
        }
      }
    }
    console.log(`Успешно импортировано документов в "${colName}": ${count}`);
  }
  console.log('\n--- ИМПОРТ ЗАВЕРШЕН УСПЕШНО! Все данные перенесены. ---');
}

restore().catch(err => {
  console.error('Критическая ошибка при импорте:', err);
});
