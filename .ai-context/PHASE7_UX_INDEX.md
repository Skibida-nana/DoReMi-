# Chỉ mục audit trải nghiệm DoReMi Phase 7

- **Checkpoint** W01 `AUDIT_COMPLETE`, W02 `CONSOLIDATION_COMPLETE`, W03 triển khai nền tảng và W04 triển khai Library/Search. [Tiến độ](../docs/phase-7/DOREMI_PHASE7_PROGRESS.md)
- **Baseline** `feature/phase-6.5-resource-power-management` / `1d46f31` + working tree FIX4-R2/R3 có sẵn, app `1.0.0-rc.9`, SQLite schema `v10`. Ứng viên `phase66.7-uat-fix4-r3-20261202`; 5 SHA-256 khớp. [Báo cáo](../docs/phase-7/PHASE-7.1-AUDIT-REPORT.md)
- **Gate** FIX4-R3 `PRODUCT_OWNER_UAT_PASS`. 6.7/6.8 `UNKNOWN` ngoài cổng Windows. 7.3–7.4 đã duyệt. Windows Stable `BLOCKED`, Backup/Restore sản phẩm vẫn P0. [Release](../docs/phase-7/DOREMI_RELEASE_READINESS_MATRIX.md)
- **Protected UI** FIX3 là visual baseline. Giữ Playlist, bảy thẻ editorial, typography, coverflow, Dual-Tone, Focus arc, tonearm layering, theme/font/Profile. Vinyl Máy B đã user-confirmed resolved qua cài đặt Windows. R3 được chủ dự án nghiệm thu tổng thể. [Registry](../docs/phase-7/DOREMI_PROTECTED_UI_REGISTRY.md)
- **Evidence** Kết quả mới và bằng chứng audit lịch sử được ghi riêng. [Test Matrix](TEST_MATRIX.md)
- **Workstreams** W11-B0 fixture, W05-F01 và W09-F01 tối thiểu trong 7.3. W04 trong 7.4. W05–W10 còn lại theo thứ tự đến 7.10. [Kế hoạch](../docs/phase-7/DOREMI_PHASE7_IMPLEMENTATION_PLAN.md)
- **Quyết định** D01–D15 và F01–F18 đã duyệt. Giữ 144 ID trong 40 nhóm đã kiểm cấu trúc và mức xác minh đối thủ như audit. [Truy vết](../docs/phase-7/DOREMI_UX_DECISION_TRACEABILITY.md)
- **Việc tiếp theo** 7.5 Playback Intelligence khi được giao. [NEXT_TASK](NEXT_TASK.md)

## Tài liệu theo công việc

| Công việc | Tài liệu |
|---|---|
| Baseline và Phase 6 | [Audit report](../docs/phase-7/PHASE-7.1-AUDIT-REPORT.md) |
| Điểm vào và ownership | [Inventory](../docs/phase-7/DOREMI_FEATURE_INVENTORY.md) · [Information Architecture](../docs/phase-7/DOREMI_INFORMATION_ARCHITECTURE.md) · [User Journeys](../docs/phase-7/DOREMI_USER_JOURNEY_MAP.md) |
| State và semantics | [Library Contract](../docs/phase-7/DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md) · [Playback Contract](../docs/phase-7/DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md) · [Settings](../docs/phase-7/DOREMI_SETTINGS_INVENTORY.md) |
| Thiết kế được bảo vệ | [Protected UI](../docs/phase-7/DOREMI_PROTECTED_UI_REGISTRY.md) |
| Giao việc | [Findings](../docs/phase-7/DOREMI_UX_FINDINGS_REGISTER.md) · [Implementation Plan](../docs/phase-7/DOREMI_PHASE7_IMPLEMENTATION_PLAN.md) |
| Nghiệm thu | [Acceptance Checklist](../docs/phase-7/DOREMI_UX_ACCEPTANCE_CHECKLIST.md) · [Release Matrix](../docs/phase-7/DOREMI_RELEASE_READINESS_MATRIX.md) |

Hợp đồng mới: [Session Restore](../docs/phase-7/DOREMI_SESSION_RESTORE_CONTRACT.md) và [Backup/Restore](../docs/phase-7/DOREMI_BACKUP_RESTORE_CONTRACT.md). Nguồn/capability, album và performance ở Library Contract, Sleep Timer ở Playback Contract.
