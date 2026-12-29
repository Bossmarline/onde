import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { errorMonitorService } from '@/services/errorMonitorService';
import { registerServiceWorker } from '@/components/common/PwaInstallBanner';
import '@/styles/global.css';

errorMonitorService.installGlobalListeners();
registerServiceWorker();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('CrowdSolve failed to mount: #root element was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
