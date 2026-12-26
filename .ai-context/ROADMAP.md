# ROADMAP.md — DoReMi Master Roadmap

- **26/12/2026 · NỐT 2.0 Master Execution Plan (`BASELINE_SAVED — M00_PENDING`)** Đã lưu nguyên văn bản kế hoạch chuẩn NỐT 2.0 (Revision 1.0, `48,001 B`, SHA-256 `86a5e6ef1960ea3bb7c832f3201eb39745593b6b7f843b6a068cb3c935a838c8`) tại [`docs/not-2.0/NOT_2_0_MASTER_EXECUTION_PLAN.md`](../docs/not-2.0/NOT_2_0_MASTER_EXECUTION_PLAN.md).

- **04/12/2026 · NRC** Product Owner phê duyệt Rust Hybrid Windows-first, Android `PAUSED`, và NRC-01.1 → NRC-02 PoC cô lập nếu physical baseline còn mở. NRC-03 và Tauri migration ở ngoài phạm vi đã duyệt. [NRC master roadmap](../docs/native-core/NRC_MASTER_ROADMAP.md) · [Owner Review](../docs/native-core/NRC_02_FINAL_REPORT.md)

> **Cập nhật trạng thái 02/12/2026.** Phase 6.6 đã `PRODUCT_OWNER_UAT_PASS` trên FIX4-R3. Phase 6.7/6.8 `UNKNOWN`. Giữ nguyên scope và số Phase 07/08/09. [Checkpoint](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)

- **Last Updated**: 2026-12-02
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130`
- **Verification Scope**: Lưu kết quả nghiệm thu Phase 6.1–6.5, xác nhận RC9 UAT-fix.3 và tiến độ ứng viên Phase 6.6.
- **Source References**: [Core Principles §15](../DOREMI_CORE_PRINCIPLES.md), [CURRENT_STATE](CURRENT_STATE.md), [NEXT_TASK](NEXT_TASK.md), [ARCHITECTURE_MAP](ARCHITECTURE_MAP.md), [Stabilization Backlog](../docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md), [Phase 6.6 Plan](../docs/phase-6/PHASE_6.6_PLAN.md).
- **Verification Status**: `RC9 UAT-FIX 16/16 PHYSICAL PASS · FIX3 USER CONFIRMED · FIX4-R3 PRODUCT_OWNER_UAT_PASS`

## 1. Roadmap cấp sản phẩm
Hai hệ đánh số lịch sử không đồng nhất; không đổi tên migration/test hoặc suy diễn tương ứng 1:1.

| Phase chính thức | Mục tiêu | Trạng thái |
|---|---|---|
| 01 | Recovery & Source Code Audit | Completed |
| 02 | Music Player First & Core Development Principles | Completed |
| 03A | Codec Manager, Security & Registry | Completed |
| 03B | Audio Quality, Processing Stability & Resource Management | Completed |
| 03.5 | AI Project Memory System | Completed |
| 04 | Complete Native Audio Integration & UI | Implemented |
| 05 | Personal Stable Release | RC.1–RC.2 baseline |
| 06 | Server Connection / DoReMi Connect | In progress |
| 07 | Advanced Listening Experience | Planned |
| 08 | Comprehensive Optimization | Planned |
| 09 | Final Release | Planned |

Các đợt triển khai lịch sử: 1A–1E Stabilization; 2A–2G Playback; 3A–3L Library; 4A–4N, 4.3–4.5.1 UI/Codec; 5.1 Optimization; 5.2–5.2.1 Personal RC. Xem [CHANGELOG](../CHANGELOG.md).

## 2. Phase 6 — 8 giai đoạn theo thông tin chủ dự án (`5 of 8 core phase milestones` — `62.5% by phase count`)
| Phase | Phạm vi | Trạng thái / điều kiện |
|---|---|---|
| 6.1 | Personal Hybrid Server Core; LAN, original-byte streaming, read-only library | `COMPLETED`; 6.1.1 Smart Shuffle/Auto Continue (rc.3), 6.1.2 Remote Playback Recovery/ALAC (rc.4), 6.1.3 Remote Search State (rc.5); kết nối LAN & truy xuất thư viện vật lý đã xác nhận |
| 6.2 | Secure Device Pairing, Identity & Access Control | `COMPLETED` (rc.6 + rc.9-uat-fix; Automated PASS; Physical UAT `2/2 PASS`) |
| 6.3 | Remote HTTPS / Tailscale Funnel | `COMPLETED` (rc.7 + rc.9-uat-fix; Automated PASS; Physical UAT `7/7 PASS` — phát FLAC qua Hotspot 4G/5G khi Client tắt Tailscale) |
| 6.4 | Smart Connection / LAN–Remote Handover | `COMPLETED` (rc.8 + rc.9-uat-fix; Automated PASS; Physical UAT `4/4 PASS` — bàn giao hai chiều LAN ↔ Remote, không tự phát khi Pause) |
| 6.5 | Resource & Power Management, long-running stability | `COMPLETED` (rc.9 + rc.9-uat-fix; Benchmark `25/25 PASS`; Physical UAT `3/3 PASS`; các mục mở rộng ghi `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE`) |
| Gate 6.3–6.5 | Combined Stabilization & Optimization Review | `COMPLETED` cho phạm vi nghiệm thu cốt lõi (`16/16 PASS` trên 2 máy Windows; đóng `BUG-UAT-001/003/005/006/007`) |
| 6.6 | Intelligent Playback Buffering | `PRODUCT_OWNER_UAT_PASS` trên `phase66.7-uat-fix4-r3-20261202`. FIX3 `15/18` là kết quả lịch sử. [FIX4-R3](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md) |
| 6.7 | Chưa khôi phục tên/phạm vi gốc | `UNKNOWN` (giả thuyết lịch sử: Android Client) |
| 6.8 | Chưa khôi phục tên/phạm vi gốc | `UNKNOWN` (giả thuyết lịch sử: Cross-platform Integration & Stabilization) |

Android single-APK là định hướng có tài liệu xác nhận, nhưng chưa xác nhận số phase. Không biến giả thuyết 6.7/6.8 thành nhiệm vụ triển khai. Android không cần VPN/Tailscale trên Client, nhạc nằm trên Host; không bắt buộc cloud/VPS/phí định kỳ. Xem [6.1 Architecture](../docs/phase-6/PHASE_6.1_ARCHITECTURE_AND_API.md), [6.3 Architecture](../docs/phase-6/PHASE_6.3_REMOTE_HTTPS_ARCHITECTURE.md).

Yêu cầu tương lai đã ghi nhận ngày 01/12/2026 gồm nguồn nhạc Google Drive cho Windows và bản sau, loại SoundCloud khỏi phạm vi, và Android cho phone, tablet, Android TV/Google TV và màn hình ô tô. Nghiên cứu Android Auto và Android Automotive OS theo thiết bị, ưu tiên lõi Android dùng chung và UI thích ứng. Các yêu cầu này theo định hướng Offline-first và Lossless-first. Phân bổ phase vẫn `UNCONFIRMED`.

## 3. Phase 7 · Thứ tự đã duyệt

Phase 07 là Advanced Listening Experience & UI Fix. Phase 6.7/6.8 `UNKNOWN` và ngoài cổng Windows. W01–W12 tiếp tục truy vết lịch sử.

1. 7.1 Product Experience Architecture Audit và 7.2 Research Consolidation & Product Decisions đã hoàn tất.
2. 7.3 Information Architecture & Foundation Implementation.
3. 7.4 Library, Search & User Flow Intelligence.
4. 7.5 Playback Intelligence.
5. 7.6 Discovery & Personalization.
6. 7.7 Settings Experience.
7. 7.8 Unified Interaction System.
8. 7.9 Connect Experience. UI-BACKLOG-03/04 tiếp tục theo dõi tại đây.
9. 7.10 Accessibility & UI Refinement. Kiểm hồi quy Vinyl và Lyrics.
10. Combined Phase 7 UAT trên ứng viên Windows.

Phase 08 Comprehensive Optimization giữ xác minh máy đích và tối ưu toàn diện. Phase 09 Final Release v1.0.0 Stable giữ Backup/Restore trong sản phẩm, release cleanup, signing, packaging và nghiệm thu W11/W12. Windows Stable `BLOCKED`. Theo dõi trạng thái ở [bảng tiến độ Phase 7](../docs/phase-7/DOREMI_PHASE7_PROGRESS.md).

## 4. Quy tắc duy trì
- ROADMAP là kế hoạch dài hạn; CURRENT_STATE là checkpoint; NEXT_TASK là nhiệm vụ thực thi gần nhất; DECISIONS là ADR; không sao chép toàn bộ giữa các file.
- Trạng thái: PLANNED, UNCONFIRMED, IN_PROGRESS, IMPLEMENTED, PENDING_PHYSICAL_UAT, COMPLETED (ghi phạm vi xác minh).
- Khi chủ dự án chốt phase mới, ghi mục tiêu, phạm vi/ngoài phạm vi, phụ thuộc, tiêu chí nghiệm thu và nguồn quyết định trước triển khai.
- Không tự mở phase, sửa Protected Areas, hay triển khai UI backlog sớm. Không ghi test PASS nếu chưa chạy sau lần sửa cuối.
- Source code là chân lý cho trạng thái triển khai; chủ dự án là nguồn phê duyệt kế hoạch tương lai. Không suy diễn kế hoạch từ code chưa tồn tại.
