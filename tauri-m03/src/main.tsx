import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { MiniPlayerRoot } from './MiniPlayerRoot';
import { installTauriLosslessApi } from './api/tauri-lossless-api';
import './styles.css';

installTauriLosslessApi();

const params = new URLSearchParams(window.location.search);
const isMiniView = params.get('view') === 'mini';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isMiniView ? <MiniPlayerRoot /> : <App />}
  </React.StrictMode>,
);
