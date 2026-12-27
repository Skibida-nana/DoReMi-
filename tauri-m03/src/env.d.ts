/// <reference types="vite/client" />
import type { LosslessDesktopApi } from '../../src/shared/types/ipc';

declare global {
  interface Window {
    losslessApi?: LosslessDesktopApi;
  }
}

export {};
