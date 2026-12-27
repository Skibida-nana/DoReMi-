# NỐT 2.0 — M04-R20 to M05 Handoff

- **UI Foundation:** `tauri-m04` now mounts `src/renderer/src/app/App.tsx` directly through `tauri-m04/src/api/tauri-lossless-api.ts` (`LosslessDesktopApi`). M05 must preserve this single shared-renderer architecture and NEVER reintroduce a synthetic shell.
- **Connect UI Readiness:** `src/renderer/src/pages/ServerPage.tsx` and `connect-store.ts` are preserved intact and ready for M05 to wire pure-Rust LAN Host/Client commands into `tauri-lossless-api.ts`.
- **Protected Reference:** `qa/packaged/not-2.0-m04-r20-stable-ui-reference/` must remain untouched during M05.
