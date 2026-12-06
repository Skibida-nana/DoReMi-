# RFE-UAT-FIX5-R2 — Security & Original File Integrity Review

- **Read-Only Media & Lyrics Access:**
  - `lyrics_engine.rs` opens audio files and sidecar `.lrc` files strictly read-only (`File::open`, `fs::read`). Never modifies original audio tags or `.lrc` files.
  - Sidecar discovery (`find_sidecar_lrc`) is restricted to the exact parent directory and exact lowercase file stem of the registered track (`<= 2 MiB`).
- **Untrusted Text Rendering:**
  - Lyrics are rendered as plain React text nodes (no `dangerouslySetInnerHTML`), preventing XSS from malformed metadata tags.
- **Capabilities & CSP:**
  - `capabilities/default.json` remains least-privilege (`dialog:allow-open`, no broad `fs:` or `shell:` permissions); `tauri.conf.json` CSP unchanged.
- **Protected Artifacts:** All 17 prior protected artifacts verified unchanged via SHA-256.
