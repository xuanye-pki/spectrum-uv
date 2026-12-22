import { HashRouter } from 'react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
import '@fontsource-variable/noto-sans-sc';
import './index.css';
import App from './App';
import { i18n } from '@/i18n';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

// Register AG Grid v37 community modules once at boot
ModuleRegistry.registerModules([AllCommunityModule]);

useWorkbenchStore.getState().connectInstrumentTelemetry().catch(() => {
  useWorkbenchStore.getState().notify(i18n.t('shell:telemetry.unavailable'), 'error');
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>
);
