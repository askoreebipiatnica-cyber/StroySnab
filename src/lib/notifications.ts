import { collection, addDoc, query, where, getDocs, onSnapshot, orderBy, limit, doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

export interface AppNotification {
  id?: string;
  userId: string;
  title: string;
  message: string;
  type: 'status_change' | 'approval_required' | 'info';
  link?: string;
  read: boolean;
  companyId: string;
  createdAt: string;
}

export const createNotification = async (notif: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
  try {
    await addDoc(collection(db, 'notifications'), {
      ...notif,
      read: false,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};

export const notifyCompanyRole = async (companyId: string, role: string, notif: Omit<AppNotification, 'id' | 'createdAt' | 'read' | 'userId' | 'companyId'>) => {
  try {
    const q = query(
      collection(db, 'users'),
      where('companyId', '==', companyId),
      where('role', '==', role)
    );
    const snap = await getDocs(q);
    const promises = snap.docs.map(userDoc => 
      createNotification({
        ...notif,
        userId: userDoc.id,
        companyId
      })
    );
    await Promise.all(promises);
  } catch (error) {
    console.error('Error notifying role:', error);
  }
};

export const markAsRead = async (id: string) => {
  const ref = doc(db, 'notifications', id);
  await updateDoc(ref, { read: true });
};

export const requestNotificationPermission = async () => {
  if (!('Notification' in window)) return false;
  const permission = await Notification.requestPermission();
  return permission === 'granted';
};

export const sendBrowserNotification = (title: string, options?: NotificationOptions) => {
  if (Notification.permission === 'granted') {
    new Notification(title, options);
  }
};
