import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import './styles/index.css';
import { DesktopMiniPlayerApp } from './components/DesktopMiniPlayerApp';

ReactDOM.createRoot(document.getElementById('mini-player-root')!).render(
  <React.StrictMode>
    <DesktopMiniPlayerApp />
  </React.StrictMode>,
);
