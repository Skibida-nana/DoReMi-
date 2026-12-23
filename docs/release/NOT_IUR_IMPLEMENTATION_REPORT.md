# NOT_IUR_IMPLEMENTATION_REPORT.md — NỐT Intelligent Update & Release Management (IUR-01 → IUR-15)

**Trạng thái:** `IUR_01_TO_15_IMPLEMENTED` · `DELTA_UPDATE_VERIFIED_97_PERCENT` · `READY_FOR_PACKAGED_PHYSICAL_UAT`  
**Nhánh làm việc:** `feature/nve-now-playing-redesign` (checkpoint trước IUR: `f44049f`)  
**Nền tảng ưu tiên:** Windows x64 (`electron-updater@6.8.11` + `electron-builder@26.18.0` NSIS Differential Download)

---

## 1. Tóm tắt triển khai (IUR-01 → IUR-15)

| Hạng mục | Trạng thái | Triển khai chính |
| :--- | :--- | :--- |
| **IUR-01** Version Management | Đã triển khai | SemVer parser/comparator (`parseSemver`, `compareSemver`, `isNewerVersion`), chặn downgrade (`allowDowngrade = false`), không tự sửa `package.json` version. |
| **IUR-02** Differential / Delta Engine | Đã triển khai & đo thực tế | `ControlledNsisUpdater` kế thừa `NsisUpdater`, dùng `.blockmap` + HTTP Range `206`, tái tạo `setup.exe` khớp SHA-256 100%, tiết kiệm **97.05%–97.08%** băng thông ở Scenario A/B/E. |
| **IUR-03** GitHub Release Distribution | Đã triển khai | `electron-builder.yml` cấu hình `provider: github`, `owner: Skibida-nana`, `repo: DoReMi-`, `releaseType: draft`, `generateUpdatesFilesForAllChannels: true`. |
| **IUR-04** Automatic Update Check | Đã triển khai | `UpdateService.scheduleAutoCheck()` trì hoãn 15s sau startup (không chặn cold start), lặp mỗi 6 giờ, im lặng khi offline (`silent: true`). |
| **IUR-05** Manual Check & Settings UI | Đã triển khai | Tab **Cập nhật** (`UpdateSettingsSection.tsx`) trong `SettingsPage.tsx` với đủ 10 trạng thái, tiến độ tải thực tế, % tiết kiệm Delta, Release Notes. |
| **IUR-06** Background Download | Đã triển khai (kèm giới hạn bandwidth) | Không dừng/pause nhạc đang phát, throttle IPC progress 4 Hz (250ms), theo dõi `isAudioPlaying`, hỗ trợ hủy/hoãn tải. *Giới hạn:* `ElectronHttpExecutor` không có API throttle băng thông byte/s trực tiếp. |
| **IUR-07** Download Recovery | Đã triển khai | Kiểm tra dung lượng trống (`checkAvailableDiskSpace`), xử lý offline/timeout/interrupted, backoff retry kiểm tra, dọn cache tạm (`pruneUpdaterCache`) mà vẫn giữ `installer.exe` + `current.blockmap`. |
| **IUR-08** Update Security & Integrity | Đã triển khai (kèm giới hạn Code Signing) | Bắt buộc HTTPS + trusted GitHub hosts (`validateTrustedUpdateUrl`), kiểm tra SHA-512 bắt buộc, guard `isMainRendererSender(event)` không cho Renderer truyền URL tùy ý. *Giới hạn:* Chưa có chứng chỉ Authenticode (`UNSIGNED_BUILD`). |
| **IUR-09** Safe Installation | Đã triển khai | Chỉ cài đặt khi SHA-512 đạt + người dùng xác nhận; trước `quitAndInstall` thực hiện `wal_checkpoint(TRUNCATE)`, flush diagnostics, dừng Native Audio & Analyzer, rồi mới thoát sạch. |
| **IUR-10** Rollback & Recovery | Đã triển khai (Documented Recovery) | `UpdateRecoveryService` lưu `update-recovery.json`, kiểm tra startup health sau update, giữ tối đa 1 bản sao `NOT-<prev>-recovery-setup.exe` trong `userData/update-recovery/`. Không tự downgrade SQLite. |
| **IUR-11** User Data Preservation | Bảo toàn 100% | `userData` ghim cố định `%APPDATA%\Lossless Player` (`resolveSafeUserDataPath`), `deleteAppDataOnUninstall: false`, `build/installer.nsh` giữ nguyên shortcut & AppUserModelID. |
| **IUR-12** Release Notes & Notifications | Đã triển khai | `sanitizeReleaseNotesHtml` loại bỏ `<script>`, `<iframe>`, `on*`, `javascript:`; hiển thị plain text an toàn; toast nhẹ trong `App.tsx` có nút hoãn. |
| **IUR-13** Release Channel Management | Đã triển khai | 3 kênh `stable` (mặc định, `latest.yml`), `beta` (`beta.yml`), `dev` (`dev.yml`); tách biệt version prerelease nghiêm ngặt. |
| **IUR-14** Full Update Fallback | Đã triển khai & xác minh | Differential Preflight + `ControlledNsisUpdater` chặn silent fallback bằng `DifferentialFallbackRequiredError`; yêu cầu xác nhận người dùng trước khi tải Full Setup (`0` bytes exe bị tải lén). |
| **IUR-15** CI/CD Release Automation | Đã triển khai | Workflow [`.github/workflows/release-windows.yml`](../../.github/workflows/release-windows.yml) build, test, smoke, đóng gói NSIS + `.blockmap` + `.yml` + `SHA256SUMS.txt` và tạo **Draft Release**. |

---

## 2. Danh sách file thay đổi & tạo mới

### File tạo mới
- [`src/shared/types/update.ts`](../../src/shared/types/update.ts) — Kiểu dữ liệu `UpdateStateSnapshot`, `UpdateChannel`, `UpdateStatus` (10 trạng thái), `UpdateAvailableInfo`, `UpdateRecoveryInfo`.
- [`src/main/services/update/update-policy.ts`](../../src/main/services/update/update-policy.ts) — SemVer, channel filter, HTTPS/GitHub host allowlist, HTML sanitizer, disk check, cache pruning.
- [`src/main/services/update/controlled-nsis-updater.ts`](../../src/main/services/update/controlled-nsis-updater.ts) — Subclass `NsisUpdater` kiểm soát fallback confirmation gate & theo dõi differential bytes.
- [`src/main/services/update/update-provider.ts`](../../src/main/services/update/update-provider.ts) — Interface `UpdatePlatformProvider` đa nền tảng.
- [`src/main/services/update/windows-update-provider.ts`](../../src/main/services/update/windows-update-provider.ts) — Provider Windows với Differential Preflight (`installer.exe`, `.blockmap`, HTTP `Range: bytes=0-0`).
- [`src/main/services/update/android-update-provider.ts`](../../src/main/services/update/android-update-provider.ts) — Placeholder mở rộng cho Android (Section 5).
- [`src/main/services/update/update-recovery-service.ts`](../../src/main/services/update/update-recovery-service.ts) — Kiểm tra startup health & sao lưu bộ cài phiên bản trước.
- [`src/main/services/update/update-service.ts`](../../src/main/services/update/update-service.ts) — Điều phối auto-check 15s/6h, retry/backoff, audio-aware state, safe install.
- [`src/renderer/src/stores/update-store.ts`](../../src/renderer/src/stores/update-store.ts) — Renderer external store & đồng bộ `isAudioPlaying`.
- [`src/renderer/src/features/updates/UpdateSettingsSection.tsx`](../../src/renderer/src/features/updates/UpdateSettingsSection.tsx) — Giao diện Cập nhật trong Settings.
- [`.github/workflows/release-windows.yml`](../../.github/workflows/release-windows.yml) — GitHub Actions Draft Release pipeline.
- [`tests/iur-update-system.test.ts`](../../tests/iur-update-system.test.ts) — Bộ test đơn vị cho IUR-01..15.
- [`scripts/iur/validate-delta-update.mjs`](../../scripts/iur/validate-delta-update.mjs) & [`scripts/iur/delta-electron-runner.mjs`](../../scripts/iur/delta-electron-runner.mjs) — Harness kiểm chứng Differential Update thực tế trên NSIS x64.

### File cập nhật
- [`package.json`](../../package.json) & `package-lock.json` — Thêm `electron-updater@^6.8.11` vào `dependencies`.
- [`electron-builder.yml`](../../electron-builder.yml) — Bật `generateUpdatesFilesForAllChannels: true`, `publish` GitHub (`draft`), `nsis.include: build/installer.nsh`.
- [`src/shared/contracts/channels.ts`](../../src/shared/contracts/channels.ts) & [`src/shared/types/ipc.ts`](../../src/shared/types/ipc.ts) — Thêm 9 kênh IPC `update:*`.
- [`src/preload/index.ts`](../../src/preload/index.ts) — Expose API `update*` qua `contextBridge`.
- [`src/main/ipc/register-ipc.ts`](../../src/main/ipc/register-ipc.ts) — Đăng ký handler `update:*` với `isMainRendererSender(event)`.
- [`src/main/index.ts`](../../src/main/index.ts) — Khởi tạo `UpdateService`, `onPrepareForInstall`, `scheduleAutoCheck`, và `dispose()`.
- [`src/renderer/src/stores/ui-store.ts`](../../src/renderer/src/stores/ui-store.ts), [`src/renderer/src/pages/SettingsPage.tsx`](../../src/renderer/src/pages/SettingsPage.tsx), [`src/renderer/src/app/App.tsx`](../../src/renderer/src/app/App.tsx) — Tab Cập nhật, toast thông báo nhẹ, đồng bộ trạng thái phát nhạc.

---

## 3. Dependency Changes
- Thêm `electron-updater@^6.8.11` vào `dependencies` (khớp `electron-builder@26.18.0`).
- Không thay đổi phiên bản `electron` (`^45.4.1`), `better-sqlite3`, hay Rust Native Core.

---

## 4. Hạn chế thực tế & Điểm cần lưu ý cho Product Owner
1. **Bootstrap Installer ban đầu:** Các bản NỐT phát hành trước giai đoạn IUR (`v1.0.0`, `v1.1.0`) không chứa `electron-updater` và chưa tạo `app-update.yml`. Người dùng cần cài đặt **một bản bootstrap đầy đủ** có tích hợp IUR để các bản cập nhật sau đó tự động dùng Differential Download.
2. **Unsigned Build (`CSC_IDENTITY_AUTO_DISCOVERY: false`):** Do chưa có chứng chỉ Code Signing EV/OV, toàn vẹn bản cập nhật dựa vào **HTTPS GitHub Releases + SHA-512 verification**. Xem chi tiết tại [`NOT_UPDATE_SECURITY_REPORT.md`](./NOT_UPDATE_SECURITY_REPORT.md).
3. **Repository Visibility:** Hiện `Skibida-nana/DoReMi-` đang ở chế độ `public`. Nếu chuyển sang `private`, cần tách Release Repository công khai (xem [`NOT_GITHUB_RELEASE_GUIDE.md`](./NOT_GITHUB_RELEASE_GUIDE.md)).
