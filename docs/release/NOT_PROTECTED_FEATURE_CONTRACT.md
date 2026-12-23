# NOT_PROTECTED_FEATURE_CONTRACT.md — Hợp đồng Bảo vệ Tính năng (Bắt buộc cho mọi AI Agent)

> Mọi thay đổi trong tương lai **KHÔNG ĐƯỢC** làm mất hoặc thoái hóa các thành phần sau (được khóa tự động bởi `tests/fix1-protected-parity.test.ts` và `scripts/iur/release-preflight.mjs`):

1. **Now Playing / Focus Vinyl / Orbital (`NowPlayingPage.tsx`, `NveSpectrumCanvas.tsx`, `FocusMinimalLyrics.tsx`, `OrbitalMinimalLyrics.tsx`):** Không bỏ vòng phổ 360° Orbital, không bỏ phổ 260 thanh Focus Vinyl, không đổi layout vòng cung đã nghiệm thu.
2. **Static Waveform (`HybridWaveformSeekBar.tsx`, `waveform-seek.ts`, `MiniPlayer.tsx`, `DesktopMiniPlayerApp.tsx`):** Không thay thế bằng thanh range thông thường.
3. **System Theme (`SystemAppearanceService`, `onSystemAppearanceChanged`, `effectiveThemeMode`):** Không hardcode nền trắng/đen cố định.
4. **Cloud & Recap (`CloudDriveManager`, `GoogleDriveSettingsSection.tsx`, `RecapService`, `RecapExperience.tsx`):** Bảo toàn nguyên trạng.
5. **Rust Native Core & Packaging (`electron.vite.nrc04.config.ts`, `native/target/nrc04/addon.node`):** `npm run build` bắt buộc build cả `nrc04` workers và `electron-builder.yml` bắt buộc đóng gói `nrc04/addon.node`.
6. **Intelligent Update (`UpdateService`, `ControlledNsisUpdater`, `release-preflight.mjs`):** Giữ nguyên `dev`/`beta`/`stable` channel isolation, SHA-512 verification, và Full Update confirmation gate.
