import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

// Read existing config
const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// Initialize admin SDK
const appAdmin = admin.initializeApp({
  projectId: firebaseConfig.projectId
});

const db = getFirestore(appAdmin, firebaseConfig.firestoreDatabaseId || '(default)');

const collections = [
  'notifications',
  'companies',
  'users',
  'projects',
  'requests',
  'suppliers',
  'budget_codes',
  'internal_companies',
  'contractors',
  'public_id_map'
];

async function backup() {
  console.log('--- НАЧАЛО ЭКСПОРТА БАЗЫ ДАННЫХ FIRESTORE ---');
  const backupData = {};

  for (const colName of collections) {
    console.log(`Скачивание коллекции: ${colName}...`);
    const snapshot = await db.collection(colName).get();
    backupData[colName] = [];

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const docItem = {
        _id: doc.id,
        _data: data,
        _subcollections: {}
      };

      // Handle subcollections for 'requests'
      if (colName === 'requests') {
        const subcollections = ['items', 'logs', 'attachments'];
        for (const subName of subcollections) {
          const subSnapshot = await doc.ref.collection(subName).get();
          if (!subSnapshot.empty) {
            docItem._subcollections[subName] = subSnapshot.docs.map(subDoc => ({
              _id: subDoc.id,
              _data: subDoc.data()
            }));
          }
        }
      }

      backupData[colName].push(docItem);
    }
    console.log(`Успешно скачано документов: ${backupData[colName].length}`);
  }

  const exportFilePath = path.join(process.cwd(), 'firestore_backup.json');
  fs.writeFileSync(exportFilePath, JSON.stringify(backupData, null, 2), 'utf8');
  console.log(`\n--- УСПЕХ! Бэкап сохранен в файл: ${exportFilePath} ---`);
  console.log('Вы можете загрузить этот файл на свой компьютер через меню проводника AI Studio.');
}

backup().catch(err => {
  console.error('Ошибка экспорта базы данных:', err);
});
