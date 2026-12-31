import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { errorMonitorService } from '@/services/errorMonitorService';
import { registerServiceWorker } from '@/components/common/PwaInstallBanner';
import '@/styles/global.css';

errorMonitorService.installGlobalListeners();
registerServiceWorker();

// After a new Vercel deployment, old cached tabs may request replaced JS chunk hashes.
// Automatically reload once to fetch the latest index.html and asset hashes.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const key = 'cs_chunk_reload_at';
    const last = Number(sessionStorage.getItem(key) ?? 0);
    if (Date.now() - last > 10_000) {
      event.preventDefault();
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('CrowdSolve failed to mount: #root element was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
