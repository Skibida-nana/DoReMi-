# ROADMAP.md — DoReMi Master Roadmap

- **Last Updated**: 2026-11-29
- **Last Verified Checkpoint**: `PHASE-6.5-RESOURCE-POWER-MANAGEMENT-RC9-20261128` (ghi nhận từ tài liệu)
- **Verification Scope**: Đối chiếu roadmap, CURRENT_STATE, NEXT_TASK, ARCHITECTURE_MAP và handoff; không chạy test.
- **Source References**: [Core Principles §15](../DOREMI_CORE_PRINCIPLES.md), [CURRENT_STATE](CURRENT_STATE.md), [NEXT_TASK](NEXT_TASK.md), [ARCHITECTURE_MAP](ARCHITECTURE_MAP.md), [Stabilization Backlog](../docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md).
- **Verification Status**: DOCUMENTATION REVIEW ONLY · PHYSICAL UAT PENDING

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

## 2. Phase 6 — 8 giai đoạn theo thông tin chủ dự án
| Phase | Phạm vi | Trạng thái / điều kiện |
|---|---|---|
| 6.1 | Personal Hybrid Server Core; LAN, original-byte streaming, read-only library | Implemented; 6.1.1 Smart Shuffle/Auto Continue (rc.3), 6.1.2 Remote Playback Recovery/ALAC (rc.4), 6.1.3 Remote Search State (rc.5) |
| 6.2 | Secure Device Pairing, Identity & Access Control | Implemented rc.6 |
| 6.3 | Remote HTTPS / Tailscale Funnel | Implemented rc.7; physical UAT pending |
| 6.4 | Smart Connection / LAN–Remote Handover | Implemented rc.8; physical UAT pending |
| 6.5 | Resource & Power Management, long-running stability | Implemented rc.9; physical UAT pending |
| Gate 6.3–6.5 | Combined Stabilization & Optimization Review | CURRENT; Internet thật, handover, sleep/resume, laptop U/8GB, soak dài; xem NEXT_TASK |
| 6.6 | Intelligent Playback Buffering | Planned, tên đã xác nhận; đọc trước thích ứng, không transcode; chờ chủ dự án cho phép mở phase |
| 6.7 | Chưa khôi phục tên/phạm vi gốc | UNCONFIRMED; giả thuyết: Android Client |
| 6.8 | Chưa khôi phục tên/phạm vi gốc | UNCONFIRMED; giả thuyết: Cross-platform Integration & Stabilization |

Android single-APK là định hướng có tài liệu xác nhận, nhưng chưa xác nhận số phase. Không biến giả thuyết 6.7/6.8 thành nhiệm vụ triển khai. Android không cần VPN/Tailscale trên Client, nhạc nằm trên Host; không bắt buộc cloud/VPS/phí định kỳ. Xem [6.1 Architecture](../docs/phase-6/PHASE_6.1_ARCHITECTURE_AND_API.md), [6.3 Architecture](../docs/phase-6/PHASE_6.3_REMOTE_HTTPS_ARCHITECTURE.md).

## 3. Phase 7
| Phase | Phạm vi | Trạng thái |
|---|---|---|
| 7.1 | Chưa khôi phục đặc tả | UNCONFIRMED |
| 7.2 | Source-aware Main Library (All/Local/Remote) | Deferred UI-BACKLOG-02 |
| 7.3 | Remote Vinyl Rotation, Lyrics Compatibility & Synchronization | Deferred UI-BACKLOG-01/05 |
| 7.4 | Lightweight Host Resource Gauges, Minimalist Server UI | Deferred UI-BACKLOG-03/04 |

Phase 08/09 chưa có đặc tả sub-phase được xác nhận tại lần đối chiếu này.

## 4. Quy tắc duy trì
- ROADMAP là kế hoạch dài hạn; CURRENT_STATE là checkpoint; NEXT_TASK là nhiệm vụ thực thi gần nhất; DECISIONS là ADR; không sao chép toàn bộ giữa các file.
- Trạng thái: PLANNED, UNCONFIRMED, IN_PROGRESS, IMPLEMENTED, PENDING_PHYSICAL_UAT, COMPLETED (ghi phạm vi xác minh).
- Khi chủ dự án chốt phase mới, ghi mục tiêu, phạm vi/ngoài phạm vi, phụ thuộc, tiêu chí nghiệm thu và nguồn quyết định trước triển khai.
- Không tự mở phase, sửa Protected Areas, hay triển khai UI backlog sớm. Không ghi test PASS nếu chưa chạy sau lần sửa cuối.
- Source code là chân lý cho trạng thái triển khai; chủ dự án là nguồn phê duyệt kế hoạch tương lai. Không suy diễn kế hoạch từ code chưa tồn tại.
