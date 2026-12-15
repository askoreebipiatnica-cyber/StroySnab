import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Requests from './pages/Requests';
import RequestForm from './pages/RequestForm';
import Projects from './pages/Projects';
import Suppliers from './pages/Suppliers';
import Users from './pages/Users';
import Analytics from './pages/Analytics';
import Companies from './pages/Companies';
import Diagnostics from './pages/Diagnostics';
import Layout from './components/Layout';
import { Toaster, toast } from 'react-hot-toast';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return (
    <div className="flex items-center justify-center h-screen theme-canvas">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 dark:border-primary-400"></div>
    </div>
  );
  
  if (!user) return <Navigate to="/login" />;

  return <>{children}</>;
}

export default function App() {
  useEffect(() => {
    // Global listener for unhandled promise rejections (useful for background Firestore sync or other async promises)
    const handleRejection = (event: PromiseRejectionEvent) => {
      // Prevent browser default behavior to handle cleanly
      event.preventDefault();
      
      const reason = event.reason;
      if (reason) {
        console.warn('Silent capture of background promise:', reason);
        const msg = reason.message || String(reason);
        if (
          msg.toLowerCase().includes('network') ||
          msg.toLowerCase().includes('offline') ||
          msg.toLowerCase().includes('failed to fetch') ||
          msg.toLowerCase().includes('connection')
        ) {
          toast.error(`Ошибка сети: соединение прервано или база данных находится в оффлайн-режиме актуализации.`, { id: 'promise-network-error' });
        } else if (msg.includes('permission') || msg.includes('Missing or insufficient permissions')) {
          toast.error('Доступ ограничен: Учетная запись не имеет прав для выполнения действия.', { id: 'promise-auth-error' });
        }
      } else {
        console.warn('Captured background empty rejection');
      }
    };

    window.addEventListener('unhandledrejection', handleRejection);

    return () => {
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Dashboard />} />
                <Route path="requests" element={<Requests />} />
                <Route path="requests/new" element={<RequestForm />} />
                <Route path="requests/:id" element={<RequestForm />} />
                <Route path="projects" element={<Projects />} />
                <Route path="suppliers" element={<Suppliers />} />
                <Route path="companies" element={<Companies />} />
                <Route path="users" element={<Users />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="diagnostics" element={<Diagnostics />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <Toaster position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
