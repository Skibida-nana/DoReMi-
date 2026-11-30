# RC9 Final Stabilization & Codex Takeover

## 1. Tóm tắt

Ngày 2026-11-30, chốt bản ứng viên `RC9 UAT-fix.3` với bốn sửa lỗi Connect, chuyển workflow sang Codex Only và hoàn thành Phase 6.6.1. Bản đã nghiệm thu vật lý 16/16 là `RC9 UAT-fix`. UAT vật lý của `.3` đang chờ.

**Xác nhận sau bàn giao** — Chủ dự án xác nhận UAT đạt cho RC9 UAT-fix.3, mở gate triển khai Phase 6.6. Không chuyển số 16/16 của bộ cài gốc sang bản `.3`.

## 2. Bốn phát hiện

| ID | Vấn đề và nguyên nhân | Sửa thực tế | Evidence | Trạng thái |
|---|---|---|---|---|
| FIX2-R2-01 | Status text bị xem là rỗng và `JSON.parse` giữ giá trị cuối của khóa trùng. | `tailscale-cli.ts` chỉ nhận JSON object/null và từ chối trùng khóa, kể cả tên khóa escape. Kiểm tra TCP/Web/Handlers/Funnel và cấu trúc phiên. | Parser regressions trong `phase65-physical-uat-regressions.test.ts`, lỗi CLI ở `phase63-tailscale-provider.test.ts`. | RESOLVED |
| FIX2-R2-02 | Có Foreground ở bất kỳ cổng nào đều làm status bị từ chối. | Tách occupancy foreground theo từng port. Quyền sở hữu handler chỉ dựa trên cấu hình background. `tailscale-funnel-provider.ts` chặn cùng port khi bật/verify và dọn đúng route đã đối chiếu. | Mock port 10.000 bị chặn, 8443 bật và tắt được, background 443 giữ nguyên. | RESOLVED |
| FIX2-R2-03 | Kết quả CLI chưa biết có thể dẫn tới xóa record ngay khi status đầu tiên chưa có route. | Ghi `activationPending` trước lệnh bật vào JSON hiện có. CLI xác nhận thành công thì ghi nhận ack. Nếu thiếu ack và chưa thấy route, giữ record qua disable, quit và reconcile; nếu thấy route khớp, đối chiếu node name, tắt đúng mount và xác nhận vắng. Gateway đóng và READY bị chặn khi outcome chưa rõ. | Mock timeout/abort, route đến muộn, interruption sau mutation, CLI vắng, cleanup lỗi và ownership thay đổi. | RESOLVED |
| FIX2-R2-04 | Listener Electron chờ dispose nhưng IPC như xoay định danh và token có thể ghi DB ngoài queue. | `connect-work-barrier.ts`, `quit-cleanup.ts`, `index.ts`, `register-ipc.ts`, Host và Client chặn Connect work mới, hủy việc hỗ trợ hủy, drain IPC/inbound/background rồi teardown và đóng DB. | Sandbox BrowserWindow gọi các channel thật, delay định danh/token trên DB SQLite thử, kiểm tra hai lần quit và từ chối IPC mới. Hồi quy Host kiểm chứng resume và CLI off chậm. | RESOLVED |

## 3. Validation và review

- Lint, build, docs:sync, codecs:verify và audit production đạt. Audit ghi 0 lỗ hổng. Bộ cài chỉ đóng manifest codec theo cấu hình hiện có.
- Electron **238/238**, 0 fail, 0 skip với FFmpeg và bộ encoder Foobar2000 trong môi trường thử. Benchmark **25/25** kịch bản, 0 lỗi. Smoke hai boot đạt trên EXE và ASAR đã hash. Ba archive setup/portable EXE/ZIP qua kiểm tra 7-Zip.
- **Tự review có cấu trúc · APPROVED_WITH_NOTES**. Đối chiếu parser với stdout JSON ở CLI được hỗ trợ, kiểm tra policy port và các chỗ ghi/xóa recovery record, quan sát closure của IPC và kiểm tra thứ tự quit từ source và test. Không mở phiên AI khác. Record pending có thể tiếp tục chặn thao tác mới nếu CLI không bao giờ cho thấy route và không có bằng chứng kết quả. CLI vẫn không cung cấp thao tác compare-and-delete nguyên tử dựa trên quan sát của DoReMi nếu có công cụ khác đồng thời sửa chính xác cùng mount. Hai giới hạn được giữ như notes cho vận hành, không thử trên cấu hình Tailscale thật của người dùng. [Tailscale status JSON](https://github.com/tailscale/tailscale/blob/v1.104.7/cmd/tailscale/cli/serve_legacy.go#L580-L597) · [Tailscale mutation](https://github.com/tailscale/tailscale/blob/v1.104.7/cmd/tailscale/cli/serve_v2.go).
- Bằng chứng phân biệt thời gian có đo, runtime, diff source/test, kết quả và hash từng tệp. [Evidence JSON](../../qa/logs/phase65-rc9-uat-fix3-evidence.json).

## 4. Bản ứng viên RC9

Thư mục `release/v1.0.0-rc.9-uat-fix.3/` chứa setup EXE, portable EXE/ZIP, unpacked EXE và ASAR. Version nội bộ vẫn là `1.0.0-rc.9`. SHA-256 bộ gốc và `.2` đối chiếu khớp. Windows code signing được bỏ qua do build hiện không cấu hình chứng thư. [SHA256SUMS](../../release/v1.0.0-rc.9-uat-fix.3/SHA256SUMS.txt) · [Windows UAT](./PHASE_6.5_WINDOWS_UAT.md#nghiệm-thu-ứng-viên-rc9-uat-fix3).

## 5. Codex Takeover

Codex là Single Writer. Review chuyển sang targeted tests → structured self-review → final diff → acceptance. Giữ wrapper read-only và báo cáo đa-AI trước đây để tham chiếu. Antigravity usage 0. [AGENTS.md](../../AGENTS.md#7-codex-only) · [ADR-051](../../.ai-context/DECISIONS.md).

## 6. Code và giao diện

Ghi Code DNA, UI DNA và component map từ source. Không có diff ở protected areas. Đối chiếu 38 tệp renderer đóng gói giống từng byte với RC9 UAT-fix. Visual baseline gồm 10 ảnh ở 1366×768 dark và 1440×900 light, dùng profile tạm và nhạc tổng hợp. UI-BACKLOG-01 được đổi mô tả thành Client Vinyl Rotation Bug, mở và để lại Phase 7.3, chưa xác định nguyên nhân. [Code DNA](../../.ai-context/CODE_CONVENTIONS.md) · [UI DNA](../../.ai-context/UI_DESIGN_SYSTEM.md) · [Visual manifest](../../qa/ui-baseline/rc9-uat-fix.3/manifest.json).

## 7. Phase 6.6.1

Đã lập data flow tới native Chromium buffer, FLAC normalization, ALAC PCM và giới hạn admission trên Host. Chọn demand cache có giới hạn làm bước thí nghiệm, giữ native làm đối chứng và chỉ bật read-ahead khi chứng minh reuse. Tổng ngân sách do đề xuất quản lý là 24 MiB, gồm 6 MiB settled PCM hiện có. Baseline có 8 kịch bản thuộc 5 profile Remote, Local FLAC, seek và handover 2 chiều. Lượt dưới bitrate đo được 1 rebuffer 672 ms, lượt 256 KiB/s với thời gian ngắt trước khi phát đo startup 2.551 ms. [Baseline](./PHASE_6.6_BASELINE_REPORT.md) · [Quyết định và mô hình security](./PHASE_6.6_PLAN.md#8-architecture-impact).

## 8. Handoff triển khai

Gộp A–E thành một nhiệm vụ: demand core, prefetch có điều kiện, recovery/handover, resource/security và QA/packaging. Mỗi stage có tệp, tiêu chí, rollback và checkpoint trong kế hoạch chính. Next-track warmup là optional và cần duyệt riêng. [Phase 6.6 §17](./PHASE_6.6_PLAN.md#17-implementation-stages-các-bước-thực-hiện-khi-được-phê-duyệt).

## 9. Git và bàn giao

Preflight trên `feature/phase-6.5-resource-power-management`, HEAD `21f1dc4`, theo dõi `origin`, staged và working tree ban đầu sạch. Các nhóm thay đổi gồm Connect Main/shared, ba nhóm hồi quy, QA baseline scripts, ảnh/manifest, quy định agent, kế hoạch và bộ nhớ. Gói release và QA logs được giữ cục bộ theo ignore rules. Checkpoint đề xuất đã chuẩn bị. Chưa commit hoặc push theo Git policy hiện hành. [Trạng thái tiếp theo](../../.ai-context/NEXT_TASK.md).

Bản giải nén encoder dùng cho QA còn trong thư mục ignore `qa/logs/rc9-fix3-env/`. Môi trường chặn lệnh dọn thư mục tạm. Bộ cài không chứa thư mục này.

## 10. Trạng thái cuối

```text
AGENT_POLICY: CODEX_ONLY
ANTIGRAVITY_USAGE: 0
FIX2_R2_01: RESOLVED
FIX2_R2_02: RESOLVED
FIX2_R2_03: RESOLVED
FIX2_R2_04: RESOLVED
FINAL_STABILIZATION: COMPLETED
FINAL_REVIEW: APPROVED_WITH_NOTES
LAST_PHYSICALLY_ACCEPTED_BUILD: RC9 UAT-fix
CURRENT_CANDIDATE: RC9 UAT-fix.3
CANDIDATE_PHYSICAL_UAT: PENDING
CODE_DNA: DOCUMENTED
UI_DNA: DOCUMENTED
VISUAL_BASELINE: CAPTURED
PHASE_6_6_1: COMPLETED
PHASE_6_6_2_TO_6_6_6_PLAN: READY
PRODUCTION_BUFFERING_IMPLEMENTATION: NOT_STARTED
NEXT_TRACK_WARMUP: PROPOSED_OPTIONAL_SCOPE
GIT_CHECKPOINT: PREPARED
NEXT_ACTION: UAT vật lý RC9 UAT-fix.3 rồi xin duyệt 6.6.2–6.6.6
SLEEP_STATUS: SKIPPED
SLEEP_REASON: powercfg /a xác nhận S3, nhưng powercfg /requests yêu cầu quyền quản trị. Chưa thể kiểm tra power requests.
```
