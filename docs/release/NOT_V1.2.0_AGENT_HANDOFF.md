# NỐT v1.2.0 — Agent Handoff & Continuity Guide

## 1. Trạng thái Workspace & Bảo vệ Artifact
- **Workspace chính:** `G:\Source code DoReMi` trên nhánh `feature/not-v1.2.0-unified-iur` (từ commit `c25de130ddc0a3a08bf4bbbb6ae33b1da3833ad8`).
- **Thư mục được bảo vệ tuyệt đối (KHÔNG ghi đè/xóa):**
  - `release/v1.0.0/`
  - `release/v1.1.0-not-uxr-fix1-stable-candidate/`
  - `G:\NOT_WINDOWS_V1.2.0_UNIFIED/` (baseline tham chiếu R19, chỉ đọc)
  - `qa/packaged/iur-r01-uat/`, `qa/packaged/iur-r02-fix1-uat/`
- **Candidate cuối cùng của v1.2.0:** `release/v1.2.0-not-final-stable-candidate/` (trạng thái `READY_FOR_FINAL_PRODUCT_OWNER_PHYSICAL_UAT`).

## 2. Quy tắc phát hành & Build bắt buộc
- Luôn chạy `npm run build` (bao gồm `nrc04` analyzer worker) trước khi đóng gói.
- Luôn dùng FFmpeg 9.1 (`DOREMI_REAL_FFMPEG_DIR=D:\ffmpeg-2026-11-23-git-05c674c913-full_build\bin`) khi chạy `npm run test:electron`.
- Luôn chạy `node scripts/iur/release-preflight.mjs --dir <dir> --version <ver> --channel <stable|beta|dev> --smoke` sau khi đóng gói.
- Tuân thủ [`NOT_FUTURE_RELEASE_CONTRACT.md`](./NOT_FUTURE_RELEASE_CONTRACT.md) và [`NOT_PROTECTED_FEATURE_CONTRACT.md`](./NOT_PROTECTED_FEATURE_CONTRACT.md).
- Không tự ý commit, push, tạo tag hoặc publish GitHub Release Stable khi chưa có phê duyệt của Product Owner.

## 3. Bước tiếp theo sau khi Product Owner UAT PASS
1. Ghi nhận kết quả UAT vào `.ai-context/CURRENT_STATE.md` & `NEXT_TASK.md`.
2. Nếu Product Owner phê duyệt phát hành Stable `v1.2.0`: kiểm tra diff, commit sạch trên nhánh phát hành, gắn tag `v1.2.0` và tải lên GitHub Releases theo `NOT_GITHUB_RELEASE_GUIDE.md` (giữ `NOT-1.2.0-x64-setup.exe`, `.blockmap`, `latest.yml`, `SHA256SUMS.txt`).
3. Khởi động workstream **NỐT Android (Honor X9e Pro)** theo [`NOT_V1.2.0_ANDROID_HANDOFF.md`](./NOT_V1.2.0_ANDROID_HANDOFF.md).
