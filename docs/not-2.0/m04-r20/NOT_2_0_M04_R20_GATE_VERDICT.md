# NỐT 2.0 — M04-R20 Gate Verdict

- **Gate:** `Stable UI/UX Parity Verification`
- **Verdict:** **`M04_R20_TECHNICAL_PASS_OWNER_VISUAL_UAT_PENDING`**
- **Date:** 2026-12-27
- **Branch:** `fix/not-2.0-m04-r20-stable-ui-parity`

## Justification
- Restored the unmodified Windows Stable v1.2.0 shared renderer (`src/renderer/src/app/App.tsx`) over Tauri 2 + pure-Rust `not-storage` + `not-windows-audio`.
- Eliminated the top-left white rectangle (`mini-player` `.transparent(true)` + bottom-right positioning + `backgroundColor` on `main`), restored real album artwork via `lossless-media://localhost/`, restored Liquid Glass, Dark/Light themes, Home, Editorial 7-card Gallery, Standard/Focus Vinyl/Orbital Now Playing, and removed all QA labels from user-facing UI.
- All automated Rust workspace, Tauri, legacy `not-windows`, lint, parity, and security (`exit 91`) checks PASS; all 7 protected baseline hashes/refs remain untouched.
- **Stopped at Owner Visual UAT.** M05 will NOT start until Product Owner reviews and approves.
