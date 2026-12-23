# NOT_UPDATE_ARCHITECTURE.md — Kiến trúc Hệ thống Cập nhật NỐT

## 1. Tổng quan kiến trúc đa nền tảng (Section 5)

Hệ thống cập nhật tách biệt rõ lớp điều phối (`UpdateService`) khỏi lớp triển khai nền tảng (`UpdatePlatformProvider`):

```text
Renderer (SettingsPage / UpdateSettingsSection / App.tsx)
   │  IPC (window.losslessApi.update*) — KHÔNG truyền URL tùy ý
   ▼
Main Process (register-ipc.ts -> isMainRendererSender guard)
   │
   ▼
UpdateService (src/main/services/update/update-service.ts)
   ├── UpdateRecoveryService (update-recovery.json + backup installer)
   ├── update-policy.ts (SemVer, Channel, HTTPS Allowlist, Sanitizer, Cache)
   └── UpdatePlatformProvider
         ├── WindowsUpdateProvider (ControlledNsisUpdater + Preflight)
         └── AndroidUpdateProvider (Placeholder cho Android APK/Store sau này)
```

- **Windows (`WindowsUpdateProvider`)**: Sử dụng `ControlledNsisUpdater` (kế thừa `NsisUpdater` từ `electron-updater@6.8.11`) kết hợp `electron-builder` NSIS + `.blockmap` + GitHub Releases (`latest.yml` / `beta.yml` / `dev.yml`).
- **Android (`AndroidUpdateProvider`)**: Tách biệt hoàn toàn; không giả định NSIS blockmap áp dụng cho APK/AAB.

---

## 2. Luồng Differential Download & Fallback Gate (IUR-02, IUR-14)

1. **Kiểm tra cập nhật (`checkForUpdates`)**:
   - `GitHubProvider` đọc metadata kênh (`latest.yml` / `beta.yml` / `dev.yml`) qua HTTPS.
   - `WindowsUpdateProvider` kiểm tra SemVer (`isNewerVersion`), kênh (`isVersionAllowedForChannel`), SHA-512 có mặt, và URL nằm trong `TRUSTED_UPDATE_HOSTS`.
2. **Differential Preflight (`runDifferentialPreflight`)**:
   - Kiểm tra `installer.exe` trong `%LOCALAPPDATA%\lossless-player-updater\installer.exe`.
   - Gửi `HEAD` kiểm tra `.blockmap` của phiên bản mới.
   - Gửi `GET` với `Range: bytes=0-0` kiểm tra HTTP `206 Partial Content`.
   - Nếu bất kỳ điều kiện nào thiếu → đặt `requiresFullUpdateConfirmation = true` và `fallbackReason` rõ ràng.
3. **Controlled Download (`ControlledNsisUpdater`)**:
   - Khi `allowFullFallback === false`, nếu `super.differentialDownloadInstaller()` trả về `true` (lỗi giữa chừng như `blockmap` hỏng hoặc `installer.exe` lệch), `ControlledNsisUpdater` ném `DifferentialFallbackRequiredError` thay vì âm thầm tải toàn bộ `Setup.exe`.
   - Chỉ khi người dùng bấm **"Xác nhận tải bản đầy đủ"**, `allowFullFallback = true` mới được bật.

---

## 3. Luồng cài đặt an toàn (IUR-09)

1. `status === 'ready-to-install'` chỉ đạt được sau khi `NsisUpdater` xác minh `DigestTransform(sha512)` thành công.
2. Không tự động cài đặt khi thoát (`autoInstallOnAppQuit = false`) hoặc khi đang phát nhạc.
3. Khi người dùng xác nhận **"Cài đặt & Khởi động lại"**:
   - `UpdateRecoveryService.recordPendingInstall()` lưu `fromVersion → toVersion` và sao lưu `installer.exe` nền (nếu có).
   - `onPrepareForInstall()` hủy scan thư viện, dừng Native Audio (`stopExperimentalAudio`), dừng Analyzer (`stopAudioAnalyzer`), flush `diagnosticsService`, chạy `PRAGMA wal_checkpoint(TRUNCATE)` trên `library.db`.
   - `quitAndInstall(true, true)` chạy NSIS silent update và khởi động lại NỐT.
