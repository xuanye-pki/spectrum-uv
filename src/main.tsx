import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { AllCommunityModule, ModuleRegistry } from 'ag-grid-community';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-sc/500.css';
import '@fontsource/noto-sans-sc/600.css';
import '@fontsource/noto-sans-sc/700.css';
import './index.css';
import { desktopTheme } from './theme/desktopTheme';
import App from './App';

// Register AG Grid v37 community modules once at boot
ModuleRegistry.registerModules([AllCommunityModule]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={desktopTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>
);
