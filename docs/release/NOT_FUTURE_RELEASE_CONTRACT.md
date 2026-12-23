# NOT_FUTURE_RELEASE_CONTRACT.md — Hợp đồng Phát hành & Cập nhật Dài hạn (AI & PO)

> **Bắt buộc cho mọi AI Coding Agent và quy trình phát hành từ sau giai đoạn IUR-R01:** Không được phá vỡ hợp đồng cập nhật dưới đây khi bổ sung tính năng mới.

## 1. Quy trình chuẩn 13 bước cho mỗi bản phát hành mới

1. Hoàn thiện source code trên nhánh phát triển.
2. Chạy `npm run lint`, `npm run test:electron`, `npm run build`, `npm run smoke:electron`.
3. Xác định target version theo SemVer (`X.Y.Z` cho `stable`, `X.Y.Z-beta.N` cho `beta`, `X.Y.Z-dev.N` cho `dev`).
4. Chạy `node scripts/iur/sync-version.mjs <X.Y.Z[-prerelease]>` để đồng bộ `package.json` + `package-lock.json`, và `npm run docs:sync` để đồng bộ `docs/USER_GUIDE.md`.
5. Chạy GitHub Actions workflow `.github/workflows/release-windows.yml` (hoặc push tag `vX.Y.Z*`).
6. Pipeline build Windows NSIS Installer (`NOT-${version}-x64-setup.exe`).
7. Pipeline tạo `.blockmap` (`NOT-${version}-x64-setup.exe.blockmap`).
8. Pipeline tạo channel metadata (`latest.yml` / `beta.yml` / `dev.yml`).
9. Pipeline chạy `npm run release:preflight -- --dir release --version <v> --channel <ch> --smoke`.
10. Chuẩn bị Release Notes an toàn (không chứa script/HTML thực thi).
11. Pipeline tạo **Draft Release** trên GitHub kèm `SHA256SUMS.txt`.
12. Product Owner kiểm tra & phê duyệt (đánh dấu `Pre-release` nếu là `beta`/`dev`), rồi bấm **Publish release**.
13. Ứng dụng NỐT tự động phát hiện bản mới và ưu tiên **Differential Download**.

---

## 2. Các quy tắc bất biến (AI Must Never Violate)

- **CẤM** phát hành chỉ một `Setup.exe` mà thiếu `.blockmap` hoặc `.yml`.
- **CẤM** xóa các release cũ và `.blockmap` nền trên GitHub (làm gãy Differential Download cho người dùng nhảy cóc phiên bản).
- **CẤM** ghi đè artifact của một version đã publish.
- **CẤM** phát hành bản `-dev` hoặc `-beta` lên kênh `stable` (`latest.yml`).
- **CẤM** vô hiệu hóa `electron-updater`, `app-update.yml`, hoặc `ControlledNsisUpdater`.
- **CẤM** nhúng GitHub Token / PAT vào source code, renderer, preload hoặc installer.
- **BẮT BUỘC** kiểm tra upgrade path + Delta Update lại nếu có thay đổi lớn về `electron`, `electron-builder`, cấu trúc `asar`, hoặc `nsis`.
- **BẮT BUỘC** giữ `deleteAppDataOnUninstall: false` và `resolveSafeUserDataPath()` (`%APPDATA%\Lossless Player`).
