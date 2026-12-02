# Báo cáo FIX4-R3 — Nghiệm thu Phase 6.6.7

> **02/12/2026 · Nghiệm thu chính thức.** `PRODUCT_OWNER_UAT_PASS` cho Phase 6.6 FIX4-R3, app `1.0.0-rc.9`, build `phase66.7-uat-fix4-r3-20261202`, theo xác nhận của chủ dự án trong yêu cầu Phase 7.3. Đây là xác nhận tổng thể. Ledger A–E giữ nguyên ô chi tiết; không có số đo/ảnh/log vật lý mới kèm theo. Automated/GUI evidence ở dưới giữ phạm vi lịch sử.

Triển khai FIX4-R3 đã hoàn tất. Chủ dự án đã nghiệm thu build trên. [Checklist Windows A–E](PHASE_6.6.7_UAT_FIX4_R3_WINDOWS_UAT.md)

## Ứng viên và điểm khôi phục

- **Ứng viên** `release/v1.0.0-rc.9-phase66-uat-fix.4-r3/` · `buildId: phase66.7-uat-fix4-r3-20261202`. [SHA256SUMS.txt](../../release/v1.0.0-rc.9-phase66-uat-fix.4-r3/SHA256SUMS.txt).
- **Packaged smoke** `PASS` trên `win-unpacked/DoReMi.exe` với `BOOT_1_ALIVE_4S=True` và `BOOT_2_ALIVE_4S=True`. Các artifact phát hành FIX4-R2 đã được xác minh nguyên vẹn.
- **Recovery checkpoint** `backups/phase-6.6.7-pre-uat-fix4-r3-checkpoint/` với `20` tệp đã được băm.

```text
1b482b3ffb98e6e35e0352c60af171487be1c6e43c8e89eb37844bfe5dd52b9c  DoReMi-1.0.0-rc.9-x64-setup.exe
3cd25e2a5b8f0bd5c64ab2c0f3326ef64902437e8d09f1f2e467d134098390b4  DoReMi-1.0.0-rc.9-x64-portable.exe
eea2ddcfe6a688f06233d7856004ad5bb97086f4153e963fe1c4ea32c7d0e961  DoReMi-1.0.0-rc.9-x64-portable.zip
6b40e8e073cb42cc9821ebf02c2210571ec0478a861b6f372751f86a724ebf1e  win-unpacked/DoReMi.exe
19613e8056629eef96821aa20e3529e7921a30b9ae5a341c3c3e81d706e5bd10  win-unpacked/resources/app.asar
```

## Nguyên nhân đã xác nhận

`UI-BACKLOG-06` liên quan đến cách `FocusMinimalLyrics.tsx` và `focus-radial-layout.ts` đo, định vị và chuyển tiếp các nhóm Lyrics.

1. `solveCandidateCount` và `buildVerticalAndArcPass` có thể trả về `widthPx` hẹp hơn chiều rộng dùng để đo hoặc ước lượng `heightPx`. Văn bản xuống thêm dòng và vượt chiều cao dành sẵn cho cả nhóm đang phát lẫn nhóm lân cận.
2. Key của cache chiều cao thiếu trạng thái browse dot và chữ ký nội dung dòng Lyrics. `stabilizeStateRef` và `measureElements` có thể ngừng đo lại hoặc bỏ qua cập nhật `measureRevision`.
3. Thời điểm `useEffect` ghi nhận vị trí và thời điểm đọc `prevVisiblePositionsRef` có thể làm các nhóm chồng lên nhau lúc bắt đầu chuyển tiếp. Quỹ đạo nhóm đang rời màn hình và khoảng hở với nút quay về cũng có thể giao nhau khi vùng browse thu nhỏ.
4. Khi chỉ có một nhóm quá cao ở `960x600`, phần tràn có thể vượt đáy viewport do thiếu clipping.

`UI-BACKLOG-01` có trạng thái `USER_CONFIRMED_RESOLVED`. Windows báo `prefers-reduced-motion` (`os-prefers-reduced-motion`). Người dùng đổi thiết lập Windows và xác nhận đĩa than quay lại. Xử lý này không cần thay đổi Vinyl, GPU hay AudioEngine. [KNOWN_ISSUES](../../.ai-context/KNOWN_ISSUES.md).

## Kết quả kiểm chứng

| Kiểm tra | Kết quả |
|---|---|
| `npm.cmd run lint` | `PASS` (`0` lỗi) |
| `npm.cmd run build` | `PASS` |
| `npm.cmd run docs:sync -- --check` | `PASS` |
| `npm.cmd run codecs:verify` | `PASS` |
| `npm.cmd audit --omit=dev` | `0 vulnerabilities` |
| `tests/phase667-fix4-r3-lyrics-layout.test.ts` | `10/10 PASS`, gồm chuyển tiếp trong Electron `BrowserWindow` thật và ca zoom `960x600@1.25x` |
| Các test Electron khác | `245 PASS / 0 FAIL / 4 SKIP` do thiếu `ffmpeg` trong PATH ở các ca skip |
| `phase667-fix4-transition-and-warmup.test.ts` | `3 PASS / 6 FAIL` do thiếu `ffmpeg` trong PATH. FIX4-R3 có `0` thay đổi mã Connect/FLAC/ALAC/warmup. |
| Visual Review · Antigravity | `VISUAL_APPROVED` |
| Technical Cross-Review · Codex CLI | `APPROVED_WITH_NOTES` sau khi xử lý các blocker của Round 1 và Round 2 |

Ma trận GUI Electron ở DPR cưỡng bức `1.25` ghi nhận **0 va chạm** trong `49` frame rAF chuyển tiếp và ở cả `9` cấu hình viewport/zoom (`1024x600`, `1266x784@1.0`, `1266x784@1.25`, `1280x720`, `1366x768`, `1600x900`, `1920x1080@1.0`, `1920x1080@1.5`, `2560x1440`). Tại thời điểm đo GUI, UAT vật lý chưa được báo cáo. Xác nhận nghiệm thu tổng thể được ghi ở đầu tài liệu. [Manifest GUI](../../qa/logs/fix4-r3-visual/manifest.json).

## Bất biến thiết kế Focus Vinyl

Vòng cung, thứ bậc chữ và gradient độ mờ là bắt buộc. Cần kim được phép chồng lên Lyrics theo chủ ý của người dùng. Chiều cao nhóm đa dòng thay đổi theo nội dung và các nhóm Lyrics phải tách nhau. Chỉ được tạo vùng loại trừ quanh cần kim khi người dùng đổi yêu cầu. Cấm dịch toàn bộ Lyrics sang phải hoặc chuyển thành cột thẳng. [FOCUS_VINYL_DESIGN_INVARIANTS](../../.ai-context/DECISIONS.md#focus_vinyl_design_invariants).

## Trạng thái bàn giao

| Hạng mục | Trạng thái |
|---|---|
| Triển khai | `IMPLEMENTATION=COMPLETED` |
| UAT vật lý | `PRODUCT_OWNER_UAT_PASS` |
| Nghiệm thu cuối | `PRODUCT_OWNER_UAT_PASS` |
| Task 2 · Intelligent Music Recommendation | `TASK_2=NOT_STARTED` · `CODEX_ONLY` |
| Task 3 · Phase 7 Backlog Completion | `TASK_3=NOT_STARTED` · `HYBRID` |
| Sleep | `SKIPPED` trước nghiệm thu; W03 không thực hiện Sleep |
