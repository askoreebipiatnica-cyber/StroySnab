import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, collection, updateDoc } from 'firebase/firestore';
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
            
            // Special handling for Super Admin
            if (firebaseUser.email === 'leglaspb@gmail.com') {
              role = 'super_admin';
              if (data.role !== 'super_admin') {
                updateDoc(doc(db, 'users', firebaseUser.uid), { role: 'super_admin' })
                  .then(() => console.log('Successfully self-healed role to super_admin in Firestore!'))
                  .catch(err => console.error('Error auto-healing role:', err));
              }
            }

            setProfile({ uid: firebaseUser.uid, ...data, role } as UserProfile);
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
