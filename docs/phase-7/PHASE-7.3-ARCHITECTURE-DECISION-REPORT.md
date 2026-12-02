# W03 · Báo cáo quyết định kiến trúc nền DoReMi

**02/12/2026 · W03 `ARCHITECTURE_COMPLETE` · Foundation `READY_FOR_OWNER_REVIEW` · Production và Windows Stable `BLOCKED`.** Đã lập các hợp đồng và thứ tự triển khai. D01–D15 tiếp tục là yêu cầu đã duyệt. Refined design, edge-case semantics và scope sản xuất cần quyết định riêng. [Quyết định](DOREMI_PRODUCT_DECISION_CONTRACT.md)

## Trạng thái Phase 6 và phạm vi Windows

- Phase 6.6 FIX4-R3 **`PRODUCT_OWNER_UAT_PASS`** cho app `1.0.0-rc.9`, build `phase66.7-uat-fix4-r3-20261202`, theo chính yêu cầu W03 của chủ dự án. Đây là acceptance cấp build, ghi riêng với lab, không điền kết quả A–E, DPI, latency, ảnh hoặc logs không được cung cấp. Không yêu cầu lặp nghiệm thu để sửa hồ sơ. Giữ 6.1–6.5 theo phạm vi đã xác nhận, rotor đã xử lý qua Windows reduced-motion, tonearm overlay, Adaptive Forward Buffer tắt và Conditional Next-Track Warmup hiện hành. [Checkpoint](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)
- Tra `rg` có mục tiêu trong docs/.ai-context, `git log --all --grep` theo 6.7/6.8/Android/cross-platform, lịch sử `git log --all -G` của roadmap/core và đối chiếu `git show d9fdff7:.ai-context/ROADMAP.md` / `git show 21f1dc4:.ai-context/ROADMAP.md`. Hai commit đều gọi các tên Android Client/cross-platform là giả thuyết; không tìm thấy định nghĩa, scope hoặc trạng thái triển khai chính thức. **6.7 và 6.8 `UNKNOWN`**. 6.6.7 là tiểu mục của 6.6. [Roadmap](../../.ai-context/ROADMAP.md)
- Đề xuất ranh giới để chủ dự án review: Windows Phase 7 chỉ thay Windows UX/foundations trên Connect hiện có; Android client và liên nền tảng được xét dưới scope/lifecycle riêng, không gán số phase. Google Drive còn là hướng tương lai. Chưa xác định scope vẫn **chặn việc cấp quyền Windows production** vì chưa có disposition được duyệt. Nếu chủ dự án xác nhận các mục ấy ngoài cổng Windows, có thể giữ số và trạng thái UNKNOWN mà xét authorization có phạm vi riêng. Tài liệu này không cấp authorization.

## Thiết kế giao việc

| Phần | Kết luận W03 |
|---|---|
| ADR A/B · nguồn, browse, album | Adapter hẹp quanh Local/Host, stable refs + revision/permissions riêng, single source. Capture scope/sort và dùng bounded paging khi đo cho thấy cần. Album group dẫn xuất từ bằng chứng release, giữ refs. |
| ADR C · Playback, restore, timer | Một bài được chọn từ Global Search, giữ manual; Library capture scope hiển thị; LIFO giữa thao tác và giữ thứ tự view trong batch. Đo/giữ counter hiện hành. Sidecar versioned/coalesced, restore paused. Sleep Timer reuse controller, không tự arm sau restart. |
| ADR D · IA, Settings | Giữ routes và owner hiện có. Per-source/view anchor và focus, shared context action, bảy nhóm Settings, giữ Profile/Audio Lab/Editorial/Focus và không dashboard. |
| ADR E · Backup Safety | WAL-safe backup, manifest phiên bản/kiểm hash, nhất quán DB/assets, staging/journal/recovery/rollback, không xuất credential. Trước migration có rủi ro và P0 Stable. |

Chủ dự án còn cần review Global Search continuation filter, partial batch, Next/Previous khi Pause, Clear vs Repeat/Auto Continue, revision drift và trạng thái offline/revoke khi restore, bounds/cadence, timer preset và re-arm/error policy, album evidence/compatibility, backup manifest và DPAPI, scope 6.7/6.8 và ủy quyền từng lát. W11-B0 trên profile fixture là lát production đầu tiên đề xuất sau G0, rồi W05-F01 và W09-F01 trước W04. Phase 08 giữ tối ưu diện rộng, Phase 09 giữ release/final UAT. [Register ADR](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md#register-adr--kết-quả-đối-chiếu-w03) [Sequence](DOREMI_PHASE7_IMPLEMENTATION_PLAN.md#w03--các-lát-triển-khai-và-điều-kiện-vào)

## Hợp đồng và bằng chứng

- [Playback và Sleep Timer](DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md) · [Session Restore](DOREMI_SESSION_RESTORE_CONTRACT.md) · [Library, nguồn, Album Identity và hiệu năng](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md).
- [Information Architecture](DOREMI_INFORMATION_ARCHITECTURE.md) · [Settings](DOREMI_SETTINGS_INVENTORY.md) · [Backup Safety](DOREMI_BACKUP_RESTORE_CONTRACT.md) · [Acceptance](DOREMI_UX_ACCEPTANCE_CHECKLIST.md) · [Release](DOREMI_RELEASE_READINESS_MATRIX.md).
- Baseline Git `1d46f31a4f0d07a74e2b895f8e3b9023264acfb9` trên `feature/phase-6.5-resource-power-management` cùng working tree có sẵn. Audit 277 pass/0 fail/8 skip và benchmark 50k là lịch sử. W03 chỉ đọc source mục tiêu và kiểm tài liệu/artifact; không chạm DB thật, production code, schema, tests, config, dependencies hoặc index. [Handoff](../../.ai-context/NEXT_TASK.md)

## Validation và phạm vi thay đổi

- `npm.cmd run docs:sync -- --check` exit 0; `git diff --check` exit 0. Node kiểm 360 liên kết/anchor nội bộ Phase 7 và context index, xác nhận D01–D15, 40 nhóm và 144 ID theo dải, khớp tham chiếu đã có. `Get-FileHash` khớp manifest FIX4-R3 5/5. Không chạy lại full suite hay nghiệm thu vật lý.
- Hash của `git diff --binary -- src tests scripts package.json package-lock.json | git hash-object --stdin` và bản `--cached` khớp trước/sau. `git write-tree` giữ 187648d302fb9f86a88aff5796f6befe55f0ba3d. Roadmap chỉ cập nhật trạng thái nghiệm thu/UNKNOWN; numbering 07/08/09 giữ nguyên.
- Tạo tại `docs/phase-7/`: `PHASE-7.3-ARCHITECTURE-DECISION-REPORT.md`, `DOREMI_SESSION_RESTORE_CONTRACT.md`, `DOREMI_BACKUP_RESTORE_CONTRACT.md`.
- Cập nhật tại `docs/phase-7/`: `PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md`, `PHASE-7.2-CONSOLIDATION-REPORT.md`, `PHASE-7.1-AUDIT-REPORT.md`, `DOREMI_PRODUCT_DECISION_CONTRACT.md`, `DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md`, `DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md`, `DOREMI_INFORMATION_ARCHITECTURE.md`, `DOREMI_SETTINGS_INVENTORY.md`, `DOREMI_PHASE7_IMPLEMENTATION_PLAN.md`, `DOREMI_UX_ACCEPTANCE_CHECKLIST.md`, `DOREMI_RELEASE_READINESS_MATRIX.md`, `DOREMI_UX_DECISION_TRACEABILITY.md`, `DOREMI_UX_FINDINGS_REGISTER.md`.
- Cập nhật tại `docs/phase-6/`: `PHASE_6.6.7_UAT_FIX4_R3_REPORT.md`, `PHASE_6.6.7_UAT_FIX4_R3_WINDOWS_UAT.md`.
- Cập nhật tại `.ai-context/`: `CURRENT_STATE.md`, `NEXT_TASK.md`, `PHASE7_UX_INDEX.md`, `ARCHITECTURE_MAP.md`, `TEST_MATRIX.md`, `TASK_1_COORDINATION.md`, `KNOWN_ISSUES.md`, `ROADMAP.md`.
