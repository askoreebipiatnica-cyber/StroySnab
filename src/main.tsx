import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Register the Service Worker to enable offline caching for the web application assets
if (typeof window !== 'undefined') {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      console.log('⚡ [PWA] New content available, please reload.');
    },
    onOfflineReady() {
      console.log('🔋 [PWA] Application caching complete. Ready for offline use.');
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
