import { collection, addDoc } from 'firebase/firestore';
import { toast } from 'react-hot-toast';

export interface OfflineRequest {
  id?: string; // local temporary id
  number?: string;
  title: string;
  projectId: string;
  projectName: string;
  budgetCodeId: string;
  budgetCode: string;
  deliveryDate: string;
  comment: string;
  items: Array<{
    materialName: string;
    quantity: number;
    unit: string;
    supplierName?: string;
    article?: string;
    note?: string;
    index?: number;
  }>;
  createdAt: string;
  updatedAt?: string;
  companyId: string;
  authorName: string;
  authorId: string;
  status: 'draft' | 'pending' | 'approved' | 'working' | 'rejected';
  pmApproved?: boolean;
  pmApproverName?: string;
  adminApproved?: boolean;
  adminApproverName?: string;
}

const DB_NAME = 'StroySnab_Offline_DB';
const STORE_NAME = 'offline_requests';
const DB_VERSION = 1;

function getDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event: any) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

export const offlineStore = {
  // Save a draft/request locally when offline
  async saveRequest(request: Omit<OfflineRequest, 'id'>): Promise<number> {
    const dbInstance = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = dbInstance.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const addRequest = store.add(request);

      addRequest.onsuccess = () => resolve(addRequest.result as number);
      addRequest.onerror = () => reject(addRequest.error);
    });
  },

  // Get all locally stored requests
  async getRequests(): Promise<OfflineRequest[]> {
    const dbInstance = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = dbInstance.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const getAllRequest = store.getAll();

      getAllRequest.onsuccess = () => resolve(getAllRequest.result || []);
      getAllRequest.onerror = () => reject(getAllRequest.error);
    });
  },

  // Delete a locally stored request after successful synchronization
  async deleteRequest(id: number): Promise<void> {
    const dbInstance = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = dbInstance.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const deleteReq = store.delete(id);

      deleteReq.onsuccess = () => resolve();
      deleteReq.onerror = () => reject(deleteReq.error);
    });
  },

  // Clear everything (safety clean)
  async clearAll(): Promise<void> {
    const dbInstance = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = dbInstance.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const clearReq = store.clear();

      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });
  },

  // Automatic or manual synchronization with Firestore
  async syncWithFirestore(firestoreDb: any): Promise<{ success: number; failed: number }> {
    const localRequests = await this.getRequests();
    if (localRequests.length === 0) {
      return { success: 0, failed: 0 };
    }

    let successCount = 0;
    let failedCount = 0;

    const syncPromise = new Promise<{ success: number; failed: number }>(async (resolve) => {
      for (const req of localRequests) {
        try {
          // Destructure items and local ID
          const { id, items, ...requestBody } = req;
          
          // Generate formal sequential number if none exists
          const finalNumber = requestBody.number || `ОФ-${Math.floor(Math.random() * 90000) + 10000}`;
          
          const supplierNames = (requestBody as any).supplierNames || Array.from(new Set((items || []).map(i => i.supplierName?.trim()).filter(Boolean)));
          const suppliersSummary = (requestBody as any).suppliersSummary || supplierNames.join(', ');

          // 1. Create main request document
          const mainRef = await addDoc(collection(firestoreDb, 'requests'), {
            ...requestBody,
            supplierNames,
            suppliersSummary,
            number: finalNumber,
            createdAt: requestBody.createdAt || new Date().toISOString()
          });

          // 2. Create nested items subcollection
          if (items && items.length > 0) {
            for (const item of items) {
              await addDoc(collection(firestoreDb, `requests/${mainRef.id}/items`), item);
            }
          }

          // 3. Delete from local IndexedDB
          if (id) {
            await this.deleteRequest(Number(id));
          }
          successCount++;
        } catch (error) {
          console.error('Error syncing local request:', error);
          failedCount++;
        }
      }
      resolve({ success: successCount, failed: failedCount });
    });

    toast.promise(syncPromise, {
      loading: 'Синхронизация офлайн-заявок со стройки...',
      success: (res: any) => `Успешно отправлено заявок: ${res.success}.${res.failed > 0 ? ` Ошибок: ${res.failed}` : ''}`,
      error: 'Ошибка оффлайн синхронизации'
    });

    return syncPromise;
  }
};
