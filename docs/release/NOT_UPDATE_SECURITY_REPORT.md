# NOT_UPDATE_SECURITY_REPORT.md — Báo cáo Bảo mật & Toàn vẹn Cập nhật

## 1. Các biện pháp bảo mật đã triển khai (IUR-08)

| Biện pháp | Chi tiết triển khai | Vị trí |
| :--- | :--- | :--- |
| **Bắt buộc HTTPS & Origin Allowlist** | Chỉ chấp nhận `https:` từ `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `github-releases.githubusercontent.com`. | `update-policy.ts` (`validateTrustedUpdateUrl`) |
| **Xác minh SHA-512 bắt buộc** | Từ chối metadata nếu thiếu trường `sha512`. `NsisUpdater` xác minh `DigestTransform(sha512)` trước khi phát sự kiện `update-downloaded`. | `windows-update-provider.ts`, `DifferentialDownloader.js` |
| **Chặn Renderer điều khiển URL/Installer** | Renderer chỉ gửi intent (`check`, `startDownload`, `installNow`, `setChannel`). Mọi IPC kiểm tra `isMainRendererSender(event)`. | `register-ipc.ts` |
| **Chống XSS trong Release Notes** | Loại bỏ `<script>`, `<iframe>`, `on*`, `javascript:` URI và render dưới dạng plain text (`<pre>`), không dùng `dangerouslySetInnerHTML`. | `update-policy.ts`, `UpdateSettingsSection.tsx` |
| **Chống Downgrade & Nhiễm kênh** | `allowDowngrade = false`, `isNewerVersion`, `isVersionAllowedForChannel` chặn cài bản thấp hơn hoặc bản `dev`/`beta` trên kênh `stable`. | `update-policy.ts`, `controlled-nsis-updater.ts` |
| **Không nhúng Token/Secret** | Không có GitHub PAT, token, hoặc secret nào trong app bundle, preload, renderer hay installer. | `electron-builder.yml`, `src/` |

---

## 2. Giới hạn Code Signing hiện tại (Cần ghi nhận rõ)

- **Hiện trạng:** `CSC_IDENTITY_AUTO_DISCOVERY: "false"` — bộ cài Windows hiện tại là **Unsigned Build**.
- **Phân biệt rõ:** SHA-512 kiểm tra **tính toàn vẹn** (file không bị hỏng/thay đổi trên đường truyền so với `latest.yml`), **không thay thế** chữ ký số Authenticode xác thực danh tính nhà phát hành ở cấp hệ điều hành Windows.
- **Hướng nâng cấp:** Khi có chứng chỉ EV/OV hoặc Azure Trusted Signing (xem [`NOT_CODE_SIGNING_GUIDE.md`](./NOT_CODE_SIGNING_GUIDE.md)), bật `publisherName` trong `electron-builder.yml`; `NsisUpdater.verifySignature()` đã sẵn sàng kiểm tra chữ ký Authenticode tự động khi `publisherName` được cấu hình.
- **Không vô hiệu hóa bảo mật HĐH:** NỐT tuyệt đối không tắt Windows Defender, SmartScreen hay UAC.
