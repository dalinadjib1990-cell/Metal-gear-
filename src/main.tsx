import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// One-time cleanup for stale dev/old service workers that cached an outdated Firestore-error bundle on phones.
const SW_CLEANUP_FLAG = 'wd_sw_cleanup_v2';
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    if (!window.localStorage.getItem(SW_CLEANUP_FLAG)) {
      window.localStorage.setItem(SW_CLEANUP_FLAG, '1');
      navigator.serviceWorker.getRegistrations().then(async (regs) => {
        if (regs.length === 0) return;
        const hadController = Boolean(navigator.serviceWorker.controller);
        await Promise.all(regs.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.includes('workbox') || k.includes('precache'))
              .map((k) => window.caches.delete(k)),
          );
        }
        if (hadController) {
          window.location.reload();
        }
      }).catch(() => {});
    }
  } catch {
    // ignore storage/SW access restrictions
  }
}

createRoot(document.getElementById('root')!).render(<App />);
