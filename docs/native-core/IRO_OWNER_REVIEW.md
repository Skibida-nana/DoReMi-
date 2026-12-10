# NỐT · IRO (NRC-05 + NRC-06 + NRC-07) Consolidated Owner Review

**Ngày:** 2026-12-05  
**Nhánh:** `feature/nrc-windows-native-core` (từ `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)  
**Phạm vi:** `WINDOWS ONLY` (Android `PAUSED`; không chuyển Tauri; không bắt đầu NRC-08; không phát hành Production Stable)

---

## A. Executive Summary & Final Verdicts

- **NRC-05 Verdict:** `NRC_05_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **NRC-06 Verdict:** `NRC_06_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **NRC-07 Verdict:** `NRC_07_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **Combined IRO Verdict:** `IRO_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **Independent Baseline & Acceptance Status:**
  - `NRC-01`: `NRC_01_PARTIAL_PHYSICAL_BENCHMARK_REQUIRED` (chờ laptop 8 GB / mạng thật)
  - `NRC-02`: `NRC_02_POC_COMPLETE_BASELINE_PENDING`
  - `NRC-04 Owner UAT`: `NRC_04_PRODUCT_OWNER_UAT_PASS` (**29/29 PASS**)
  - `Hardware Output Verification`: `HARDWARE_BIT_PERFECT_NOT_VERIFIED`

Đã hoàn tất kiến trúc **IRO (Intelligent Resource Optimization)** trên nền **NRC-03/04**:
1. **NRC-05 (Intelligent Playback Buffering):** Adaptive frame-aligned PCM ring sizing + refill hysteresis + explicit 11-state `BufferState` + latest-wins seek preemption (9 stale replies / 1 completion tại `0.9 s`, `0` underrun dưới áp lực) + adaptive byte budgets (`1–4 MiB`) & `reclaimToBudget` trong `RemotePlaybackBuffer` (giữ nguyên `Next-track Head Warmup ≤ 1 MB` và `X-DoReMi-Source-Revision`).
2. **NRC-06 (Intelligent Resource Manager):** Một nguồn điều phối thống nhất gồm `ResourcePolicyEngine` (`not-core` Rust, rule-based với hysteresis, dwell, cooldown, 2-sample debounce, `unknown -> conservative`) + `IroResourceCoordinator` (`src/main/services/resource/iro-resource-coordinator.ts`, Tiers 0–4, Background Work Scheduler `1..4`, power/visibility awareness, `ResourcePolicySample` gửi xuống Utility Process ở cadence tối đa 500 ms).
3. **NRC-07 (Cache & Memory Optimization):** Một reusable bounded PCM conversion scratch pool mỗi decoder (tái sử dụng `259,848 B` trên `128` revisions, thu hồi `4,608 B -> 0 B` khi pause dưới áp lực, ring thu gọn `64 KiB -> 32 KiB` khi resume), bounded `4 MiB` / `128`-entry LRU thumbnail cache trong `ArtworkService` (`reclaimThumbCache`), và dynamic background concurrency trong `LibraryService`.

---

## B. Autonomous Agent Coordination

| Agent | Phạm vi thực hiện | Handoff & Bằng chứng |
|---|---|---|
| **Agent A — Codex (`codex exec`)** | Xuất bản `IRO_RESOURCE_CONTRACT.md` & `src/shared/types/iro-resource.ts` (`CONTRACT_READY`), triển khai Rust NRC-05/06/07 (`not-core`, `not-audio`, `not-windows`) & `src/main/native/audio-{worker,service,ipc}.ts`, chạy `16/16` Rust, `15/15` Node & Electron-as-Node, `7/7` WASAPI addon. | [IRO_BACKEND_CHECKPOINT.md](IRO_BACKEND_CHECKPOINT.md), `qa/logs/iro/backend-*.{txt,json}`. |
| **Agent B — Antigravity (Orchestrator)** | Khôi phục **FFmpeg 9.1** (`18/18` FFmpeg tests PASS), đo baseline NRC-04, gọi Codex CLI (`task-386`) & nhận handoff không cần Owner trung gian, triển khai `IroResourceCoordinator`, `RemotePlaybackBuffer` adaptive/reclaim, `ArtworkService` LRU thumb cache, `LibraryService` concurrency hook, `src/main/index.ts` (`--nrc07-iro`), đóng gói `qa/packaged/nrc07/`, chạy Before/After benchmark & full regression (`351/351` Electron PASS). | [IRO_COORDINATION.md](../../.ai-context/IRO_COORDINATION.md), [IRO_TASK_STATE.json](../../.ai-context/IRO_TASK_STATE.json), `qa/logs/iro/nrc07-*.json`. |

- **Giới hạn ghi nhận:** Phiên sandbox `codex exec` bị AppContainer ACL chặn launch Chromium trực tiếp; Antigravity đã thực thi toàn bộ packaged Electron E2E & full Electron suite ở host thành công.

---

## C–G. Baseline, Environment & Results

- **Hardware / OS:** Windows 11 Pro 26200, Intel Core i5-14600K (20 logical CPUs), `31.65 GiB` RAM, Electron `45.4.1`, Rust `1.100.1` (`--offline --locked`), FFmpeg `9.1-essentials_build` (process-level PATH).
- **Before / After Comparable Packaged Benchmark (`NOT NRC-04 Experimental.exe` vs `NOT NRC-07 IRO Experimental.exe --nrc07-iro`):**

| Metric | NRC-04 Baseline | NRC-07 IRO (`--nrc07-iro`) | Delta | Evidence |
|---|---:|---:|---:|---|
| Disabled verify wall time | `200.19 ms` | `95.80 ms` | `-104.39 ms` | `nrc04-baseline.json` vs `nrc07-after.json` |
| Worker handshake | `70.07 ms` | `62.95 ms` | `-7.12 ms` | `nrc04-baseline.json` vs `nrc07-after.json` |
| Open source (`wav-16-44100`) | `1.96 ms` | `0.57 ms` | `-1.39 ms` | `nrc04-baseline.json` vs `nrc07-after.json` |
| First WASAPI Shared clock | `50.22 ms` | `43.15 ms` | `-7.07 ms` | `nrc04-baseline.json` vs `nrc07-after.json` |
| Utility Process Working Set (active) | `63,036 KiB` (`61.56 MiB`) | `63,292 KiB` (`61.81 MiB`) | `+256 KiB` (`+0.4%`) | `nrc04-baseline.json` vs `nrc07-after.json` |
| Orphan processes after stop | `0` | `0` | `0` | `nrc04-baseline.json` vs `nrc07-after.json` |

- **Remote ALAC 24/48 Baseline (`benchmark-phase667-alac.ts`):** Giữ nguyên tại `qa/logs/iro/alac-baseline.json` (`1` probe `131,072 B` trên faststart fixture, `156.32 ms` fast / `6.60 s` restricted profile từ NRC-01 cho remote HTTPS; tối ưu giao thức Connect ngoài phạm vi NRC-05/07).
- **Cache & Memory Accounting:**
  - `native-pcm-ring`: `64 KiB` (`16,384` frames @ 44.1kHz stereo, co xuống `32 KiB` khi resume dưới pressure).
  - `decoder-scratch`: `4,608 B` (thu hồi về `0 B` khi pause dưới pressure).
  - `native-read-cache`: `64 KiB` cố định.
  - `remote-playback-buffer`: `1–4 MiB` raw / `1–2 MiB` work (`reclaimToBudget` theo policy).
  - `artwork-thumb-cache`: `0.5–4 MiB` (`128` entries LRU, `reclaimThumbCache` về `0 B` khi critical pressure; ảnh full-res không giữ trong RAM).

---

## L–P. Regression, Protected Features, Artifacts & Rejected Optimizations

| Suite | PASS | FAIL | SKIP | Ghi chú |
|---|---:|---:|---:|---|
| Rust (`fmt`, `clippy -D warnings`, `cargo test --include-ignored`) | 16 | 0 | 0 | `not-core`, `not-audio`, `not-windows` |
| `tsc --noEmit`, `build`, `docs:sync`, `codecs:verify`, `smoke:electron` | PASS | 0 | 0 | — |
| Electron Full Suite (kèm FFmpeg 9.1) | 351 | 0 | 9 | 9 skip là optional QAAC/FHG/Encoder Pack |
| Node Full Suite (kèm FFmpeg 9.1) | 350 | 1* | 9 | *`phase64-playback-handover-e2e.test.ts` flake timeout dưới tải 75 worker; chạy lại đơn lẻ **PASS** (`18.92 s`) |
| Packaged `NOT NRC-07 IRO Experimental.exe` (`disabled` / `enabled`) | 1 / 11 | 0 | 0 | `qa/logs/iro/nrc07-packaged-{disabled,enabled}.json` |

- **Experimental Build:** `qa/packaged/nrc07/win-unpacked/NOT NRC-07 IRO Experimental.exe` (`SHA-256: 76112DE9612029AC2A72ED2B895C5D31B8A9E5916F7C51DCDA83642CD17F1C91`; `app.asar`: `C79AE2A2DA7A552036DF534E67846657F68FF1AFD51281532EFFCBE43E67DD4D`; `addon.node`: `ABD81EBAF5F973D2CBF16C24EE95971A18178CD9075C23DC8D375A0CD407FF76`). Kích hoạt bằng `--nrc04-native-audio --nrc07-iro` (hoặc `--nrc07-iro` riêng cho IRO policy).
- **Protected Baseline SHA-256 (100% nguyên vẹn):**
  - `NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1`
  - `NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092`
  - `NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E`
  - `NOT NRC-04 Experimental.exe`: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3`
- **Rejected / Deferred Optimizations:**
  - Không thêm lock-free dynamic ring resize giữa lúc đang phát (tránh rủi ro real-time; chỉ resize tại điểm `resume` an toàn).
  - Không cache ảnh bìa full-res `15 MB` trong RAM (chỉ cache thumbnail `≤ 256 px` trong trần `4 MiB`).
  - Không bật speculative network read-ahead mặc định (giữ bảo toàn chính sách Phase 6.6).
  - Không thay đổi kiến trúc `getLibrarySnapshot` (chuyển sang NRC-09 nếu cần pagination).

---

## R–S. Remaining Physical UAT & NRC-08 Proposal

- **Remaining Physical UAT:** Xem [IRO_PHYSICAL_UAT_GUIDE.md](IRO_PHYSICAL_UAT_GUIDE.md) (chỉ kiểm tra các điểm mới của IRO trên laptop 8 GB / pin / AC / seek liên tiếp / artwork scroll, không lặp lại 29 bài NRC-04 đã PASS).
- **NRC-08 Proposal (chưa triển khai):** Nghiên cứu & triển khai Native DSP / Parametric & Graphic EQ / ReplayGain / Fade trong Rust (`not-audio` / `rustfft`) để mở khóa xử lý tín hiệu ngay trên đường WASAPI mà không cần fallback về Web Audio, giữ nguyên chế độ Pure Audio bypass.
