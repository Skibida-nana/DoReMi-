import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installTauriLosslessApi } from './tauri-preload-shim';
import { App } from '@renderer/app/App';
import './tauri-styles.css';

installTauriLosslessApi();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
