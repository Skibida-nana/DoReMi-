# NOT_IUR_GITHUB_E2E_REPORT.md — Đánh giá GitHub Release Pipeline & Trạng thái E2E

## 1. Trạng thái hiện tại
- **Pipeline Configuration (`electron-builder.yml` + `.github/workflows/release-windows.yml`):** **VERIFIED (Local Preflight PASS)**.
- **Real GitHub End-to-End (`dev.1` → `dev.2` tải trực tiếp từ `github.com/Skibida-nana/DoReMi-/releases`):** **`NOT_RUN / BLOCKED_PENDING_PO_APPROVAL`** (do agent không được tự ý `git push`, tạo tag hay publish Release công khai khi chưa có phê duyệt của Product Owner).

---

## 2. Kết quả Audit Quyền truy cập & Distribution (IUR-R01-04)

| Tiêu chí | Hiện trạng xác minh | Ghi chú quan trọng |
| :--- | :--- | :--- |
| **Repository** | `Skibida-nana/DoReMi-` (**Public**) | `GitHubProvider` truy cập trực tiếp `releases/latest` / `releases.atom` / `releases/download/<tag>/...` qua HTTPS không cần PAT. |
| **Draft Release vs Updater** | `releaseType: draft` | **Lưu ý:** Draft Release trên GitHub chỉ hiển thị với người có quyền write + token; `electron-updater` trên máy người dùng (không có token) chỉ nhìn thấy **Published Release** hoặc **Published Pre-release** (`beta`/`dev`). Để kiểm thử E2E thực tế trên kênh `dev`, Product Owner cần bấm **Publish release (with Pre-release checked)** cho `1.2.0-dev.1` & `1.2.0-dev.2`. |
| **Private Source Repo (Nếu chuyển Private sau này)** | Khuyến nghị tách Release Repo | Nếu chuyển `DoReMi-` sang `Private`, tuyệt đối không nhúng PAT vào app; tạo một repo `Public` riêng chỉ chứa GitHub Releases và trỏ `electron-builder.yml` + `DEFAULT_GITHUB_UPDATE_FEED` sang repo đó. |
| **CI Workflow Fix** | Đã sửa `release-windows.yml` | Thay `npm run test` (treo 6 file trên Node v26) bằng `npm run test:electron` suite + tích hợp `node scripts/iur/release-preflight.mjs --smoke` + truyền `-c.publish.channel=$channel`. |

---

## 3. Bằng chứng thay thế cục bộ (Local HTTP Range 206 Simulation — Không tính là GitHub E2E)
- Đã chạy `scripts/iur/delta-electron-runner.mjs` dùng `ElectronHttpExecutor` thật + single-range HTTP `206` (`useMultipleRangeRequest: false`, mô phỏng chính xác hành vi `GitHubProvider`):
  - `1.2.0-dev.1` → `1.2.0-dev.2`: **97.08% savings** (`3,958,541 B` / `135,358,718 B`)
  - `1.2.0-dev.2` → `1.2.0-dev.3`: **97.12% savings** (`3,900,585 B` / `135,358,666 B`)
  - `1.2.0-dev.1` → `1.2.0-dev.3`: **97.05% savings** (`3,988,978 B` / `135,358,666 B`)
- Bước GitHub E2E thật nằm trong [`NOT_IUR_FINAL_PHYSICAL_UAT.md`](./NOT_IUR_FINAL_PHYSICAL_UAT.md) (Nhóm B) để Product Owner xác nhận sau khi publish 2 bản `dev` Pre-release.
