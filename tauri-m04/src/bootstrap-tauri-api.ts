import { installTauriLosslessApi } from './api/tauri-lossless-api';

// Must execute before any renderer store module is evaluated so
// `getAudioEngine()` -> `createBrowserNativeAudioTransport()` captures
// `window.losslessApi.nativeAudioRequest` instead of `null`.
installTauriLosslessApi();
