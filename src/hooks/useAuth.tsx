import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, collection, updateDoc, getDoc, setDoc, getDocs } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';

export type UserRole = 'admin' | 'employee' | 'super_admin';

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: UserRole;
  isApprover?: boolean;
  companyId: string;
  assignedProjectIds?: string[];
  telegramChatId?: string;
  tgLinkCode?: string;
}

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  selectedCompanyId: string;
  setSelectedCompanyId: (id: string) => void;
  companies: any[];
}

const AuthContext = createContext<AuthContextType>({ 
  user: null, 
  profile: null, 
  loading: true,
  selectedCompanyId: '',
  setSelectedCompanyId: () => {},
  companies: []
});

let hasMigrated = false;

const migrateLegacyResourcesToSharedCompany = async () => {
  if (hasMigrated) return;
  hasMigrated = true;
  const collectionsToMigrate = [
    'projects',
    'requests',
    'suppliers',
    'contractors',
    'budget_codes',
    'internal_companies'
  ];

  try {
    console.log("Starting legacy resource migration to 'shared-stroysnab-company-id'...");
    for (const colName of collectionsToMigrate) {
      const snap = await getDocs(collection(db, colName));
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        if (d.companyId && d.companyId !== 'shared-stroysnab-company-id') {
          await updateDoc(docSnap.ref, { companyId: 'shared-stroysnab-company-id' });
          console.log(`Migrated doc ${colName}/${docSnap.id} to shared company ID`);
        }
      }
    }
    console.log("Finished legacy resource migration successfully.");
  } catch (err) {
    console.error("Migration of legacy resources failed:", err);
  }
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCompanyId, setSelectedCompanyIdState] = useState(() => {
    return localStorage.getItem('super_admin_selected_company') || '';
  });
  const [companies, setCompanies] = useState<any[]>([]);

  const setSelectedCompanyId = (id: string) => {
    setSelectedCompanyIdState(id);
    localStorage.setItem('super_admin_selected_company', id);
  };

  useEffect(() => {
    if (profile?.role === 'super_admin') {
      const unsubscribe = onSnapshot(collection(db, 'companies'), (snap) => {
        const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setCompanies(list);
        
        const stored = localStorage.getItem('super_admin_selected_company');
        if (stored === '') {
          setSelectedCompanyIdState('');
        } else if (stored && list.some(c => c.id === stored)) {
          setSelectedCompanyIdState(stored);
        } else {
          // Default to All Companies ("") on initial load
          setSelectedCompanyIdState('');
          localStorage.setItem('super_admin_selected_company', '');
        }
      }, (err) => {
        console.error("Error listening to companies:", err);
      });
      return () => unsubscribe();
    } else {
      setCompanies([]);
      setSelectedCompanyIdState('');
    }
  }, [profile]);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      // Clean up previous profile listener if any
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setLoading(false);
      } else {
        // Fetch profile
        unsubscribeProfile = onSnapshot(doc(db, 'users', firebaseUser.uid), (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            let role = data.role as UserRole;
            let companyId = 'shared-stroysnab-company-id';

            if (data.companyId !== 'shared-stroysnab-company-id') {
              updateDoc(doc(db, 'users', firebaseUser.uid), { companyId: 'shared-stroysnab-company-id' })
                .then(() => console.log('Successfully aligned companyId to shared-stroysnab-company-id in Firestore!'))
                .catch(err => console.error('Error auto-healing companyId:', err));
            }

            // Sync/Verify the existence of the shared company
            migrateLegacyResourcesToSharedCompany();
            const compRef = doc(db, 'companies', 'shared-stroysnab-company-id');
            getDoc(compRef).then((compSnap) => {
              if (!compSnap.exists()) {
                setDoc(compRef, {
                  name: 'СтройСнаб',
                  createdAt: new Date().toISOString(),
                  settings: {
                    currency: 'RUB',
                    vat: 20
                  }
                }).then(() => console.log('Created shared company Stroysnab!'))
                  .catch(err => console.error('Error creating shared company:', err));
              }
            });

            // Special handling for Super Admin
            if (firebaseUser.email === 'leglaspb@gmail.com') {
              role = 'super_admin';
              if (data.role !== 'super_admin') {
                updateDoc(doc(db, 'users', firebaseUser.uid), { role: 'super_admin' })
                  .then(() => console.log('Successfully self-healed role to super_admin in Firestore!'))
                  .catch(err => console.error('Error auto-healing role:', err));
              }
            }

            // Special handling for Admin (labeled to user as "Сотрудники", but role is 'admin' or 'employee' depending on synchronization)
            if (firebaseUser.email === 'admin@system.local') {
              role = 'admin';
              if (data.role !== 'admin') {
                updateDoc(doc(db, 'users', firebaseUser.uid), { role: 'admin' })
                  .then(() => console.log('Successfully self-healed role to admin in Firestore!'))
                  .catch(err => console.error('Error auto-healing role:', err));
              }
            }

            setProfile({ uid: firebaseUser.uid, ...data, role, companyId } as UserProfile);
            setLoading(false);
          } else {
            console.warn("Profile document does not exist for UID:", firebaseUser.uid);
            setProfile(null);
            setTimeout(() => {
              // Only set loading false if we still don't have a profile
              setLoading(false);
            }, 3000);
          }
        }, (error) => {
          console.error("Profile fetch error for UID:", firebaseUser.uid, error);
          setProfile(null);
          setLoading(false);
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
        });
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, loading, selectedCompanyId, setSelectedCompanyId, companies }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
