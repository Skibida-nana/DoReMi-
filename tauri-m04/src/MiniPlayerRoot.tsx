import React, { useEffect } from 'react';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { DesktopMiniPlayerApp } from '../../src/renderer/src/components/DesktopMiniPlayerApp';
import { installTauriLosslessApi } from './api/tauri-lossless-api';

installTauriLosslessApi();

export function MiniPlayerRoot() {
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button, input, a, [data-no-drag], [role="slider"]')) {
        return;
      }
      void getCurrentWebviewWindow().startDragging().catch(() => {});
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, []);

  return <DesktopMiniPlayerApp />;
}
