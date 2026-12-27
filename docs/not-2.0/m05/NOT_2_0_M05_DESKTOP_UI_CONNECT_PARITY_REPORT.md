# NỐT 2.0 — M05 Desktop UI Connect Parity Report

## 1. `ServerPage.tsx` ↔ Rust `ConnectHostManager` Wiring
- Added `tauri-m04/src/api/tauri-connect-bridge.ts` implementing typed `connectGetHostSnapshot`, `connectStartHost`, `connectStopHost`, `connectUpdateHostConfig`, `connectCreateInvitation`, `connectRevokeInvitation`, `connectApproveEnrollment`, `connectRejectEnrollment`, `connectRevokeDevice`, `connectDisconnectDevice`, `connectRemoveDevice`, `connectCheckRemoteProvider`, `connectEnableRemoteAccess`, `connectDisableRemoteAccess`, and `connectGetClientSnapshot`.
- Wired into `tauri-lossless-api.ts` and `tauri-adapter.ts` (`connect_host_*` Tauri commands) with zero `any` and zero modifications to `src/renderer/src/pages/ServerPage.tsx` layout or M04-R20 Design Heritage Lock.
- TypeScript strict check (`tsc --noEmit`), Vite bundle (`vite build`), and Tauri release build (`tauri:build`) all exited `0`.
