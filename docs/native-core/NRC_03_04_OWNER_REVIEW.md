# NỐT · NRC-03 & NRC-04 Consolidated Owner Review Report

**Ngày:** 2026-12-04  
**Nhánh:** `feature/nrc-windows-native-core` (từ `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)  
**Phạm vi:** `WINDOWS ONLY — EXPERIMENTAL NATIVE PLAYBACK` (mặc định TẮT; Android `PAUSED`)

---

## 1–3. Executive Summary & Verdicts

- **NRC-03 Verdict:** `NRC_03_COMPLETE_READY_FOR_OWNER_REVIEW`
- **NRC-04 Verdict:** `NRC_04_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **Hardware Output Verification:** `HARDWARE_BIT_PERFECT_NOT_VERIFIED`

Đã hoàn thành kiến trúc Hybrid Audio Engine thử nghiệm trên Windows x64:
- **Rust Native Core (`not-core`, `not-audio`, `not-windows`)** dùng `symphonia 0.5.5` (FLAC, ALAC/MP4, PCM WAV) + `windows 0.58.0` (WASAPI Shared & Exclusive, `IMMDeviceEnumerator`, `IMMNotificationClient`, `IAudioClock`) + `napi-rs 3.16.3`.
- **Electron Utility Process (`nrc04-worker`) + Main IPC (`register-ipc.ts`, `audio-service.ts`)** cô lập hoàn toàn native crash/timeout khỏi Main Process và Renderer.
- **Renderer Integration (`NativeAudioAdapter`, `AudioEngine`, `player-store.ts`, `SettingsPage.tsx`, `AudioLabPage.tsx`)** bảo toàn Single Playback Ownership, giữ nguyên `Existing Engine` mặc định, chỉ hiển thị cấu hình Native Output khi build thử nghiệm bật cờ `--nrc04-native-audio`, và báo cáo trung thực mức xác minh tín hiệu.

---

## 4. Agent Contributions & Autonomous Coordination Verification

| Agent | Phạm vi sở hữu & đóng góp | File tiêu biểu | Bằng chứng |
|---|---|---|---|
| **Agent A — Codex** | Xuất bản hợp đồng v1 (`NRC_03_04_NATIVE_AUDIO_CONTRACT.md`), `not-audio` (Symphonia, bounded SPSC ring, PCM parity, seek, corrupt tests), `not-windows` (WASAPI Shared/Exclusive, `IMMNotificationClient`, `IAudioClock`), `src/main/native/audio-{protocol,service,worker,ipc,verify-audio}.ts`, `scripts/nrc04/*`, `qa/packaged/nrc04/`. | `native/crates/**`, `src/main/native/**`, `src/shared/types/native-audio.ts`, `tests/nrc04-wasapi-protocol.test.ts` | `cargo test` (`12/12`), `verify-addon.mjs` (`7/7`), `verify-worker.mjs` (`3/3`), `NRC_03_BACKEND_CHECKPOINT.md`, `NRC_04_BACKEND_CHECKPOINT.md`. |
| **Agent B — Antigravity** | Điều phối `.ai-context/NRC_03_04_TASK_STATE.json`, nạp Cargo offline cache (`symphonia 0.5.5`, `windows 0.58.0`, `sha2 0.10.9`), tích hợp `preload` + `NativeAudioAdapter` + `AudioEngine` single-ownership + `SettingsPage` + `AudioLabPage`, sửa lỗi `this.generation` trong `audio-service.ts`, rebuild & chạy E2E packaged `NOT NRC-04 Experimental.exe`, chạy full regression & viết báo cáo tổng hợp. | `src/preload/index.ts`, `src/shared/types/ipc.ts`, `src/renderer/src/player/native-audio-adapter.ts`, `src/renderer/src/player/audio-engine.ts`, `src/renderer/src/stores/player-store.ts`, `src/renderer/src/pages/{SettingsPage,AudioLabPage}.tsx`, `src/main/native/audio-service.ts`, `tests/nrc04-renderer-integration.test.ts` | `tsc --noEmit` (`0`), `20/20` targeted Electron, `11/11` packaged E2E, `323/323` Node & Electron non-FFmpeg suites. |

**Autonomous Coordination Verification:**
- **Cơ chế tự động thực tế:** Antigravity gọi `codex exec -s workspace-write` và `codex exec resume --last` trên `codex-cli 0.172.0`, giao tiếp qua `.ai-context/NRC_03_04_TASK_STATE.json` và `docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md`. Không dùng UI automation hay bypass sandbox.
- **Số lần handoff đã kiểm thử:** 3 lần (`Stage 0 → Codex Contract/Core`, `Antigravity nạp Cargo cache → resume Codex NRC-03/04`, `Codex hit quota → Antigravity tiếp quản sửa bug audio-service.ts, rebuild & full regression`).
- **Giới hạn IDE/CLI ghi nhận:** (1) `codex exec -s workspace-write` chặn mạng nên không tự fetch `crates.io`; Antigravity phải chạy `cargo fetch` ở host shell; (2) Codex đạt usage limit ở cuối NRC-04 packaging; (3) AppContainer ACL của phiên sandbox Codex từng chặn Electron launch trước JS, trong khi host Antigravity chạy `NOT NRC-04 Experimental.exe` thành công `11/11 PASS`. Không cần Product Owner can thiệp trung gian trong suốt quá trình.

---

## 5–8. PCM Fidelity, Codec Support, WASAPI & Signal Path

- **Codec Support Matrix:**
  - `FLAC`: Decode `VERIFIED`, Seek `VERIFIED`, PCM SHA-256 parity `PASS` (`16/44.1`, `24/96`, `24/192`).
  - `ALAC` (`.m4a` ISO MP4): Decode `VERIFIED`, Seek `VERIFIED`, PCM SHA-256 parity `PASS` (`16/44.1`, `24/96`; lưu ý Media Foundation M4A padding cuối packet được tính đồng nhất vào reference).
  - `WAV_PCM`: Decode `VERIFIED`, Seek `VERIFIED`, exact bytes `PASS` (`16/44.1`, `24/96`, `24/192`, `24-in-32`, `32-bit int`, `float32`).
  - `MP3 / AAC / OGG / Opus / Remote Connect`: Không giải mã qua Rust trong NRC-03/04; tự động giữ/fallback sang `Existing Engine` (`Web Audio`).
- **WASAPI Shared & Exclusive:**
  - Shared Mode: Event-driven render thread đọc từ bounded SPSC PCM ring (`64 KiB`), đồng hồ từ submitted frames trừ device padding. Báo nhãn **`Shared Mode · Bit-Perfect Unavailable`**.
  - Exclusive Mode (Opt-in): Thương lượng exact `WAVEFORMATEXTENSIBLE` (`IsFormatSupported`), theo dõi `IAudioClock`, xử lý `DEVICE_IN_USE` / `DEVICE_INVALIDATED` / `OUTPUT_FORMAT_UNSUPPORTED` theo fallback policy (`shared` hoặc `stop`). Báo nhãn **`Exclusive — Format Matched (Hardware Output Not Verified)`**.
  - Pure Audio: Digital gain `= 1.0`, bypass DSP/ReplayGain/Fade; từ chối bằng `PURE_AUDIO_CONFLICT` nếu có xung đột cấu hình.

---

## 9–11. Benchmarks & Resource Overhead

| Hạng mục | Kết quả đo thực tế | Nguồn |
|---|---|---|
| **PCM Ring Microbenchmark** | `12,800,000` stereo frames / `64.684 ms` qua buffer `64 KiB` (**`1,509.75 MiB/s`**) | [NRC_03_BACKEND_CHECKPOINT.md](NRC_03_BACKEND_CHECKPOINT.md) |
| **ALAC 16/44.1 Decoder (100×4s)** | First-PCM p50 **`0.306 ms`** / p95 **`0.390 ms`**, throughput **`109.29 MiB/s`**, peak WS **`4.83 MiB`** | [NRC_03_BACKEND_CHECKPOINT.md](NRC_03_BACKEND_CHECKPOINT.md) |
| **ALAC 24/96 Decoder (100×4s)** | First-PCM p50 **`0.355 ms`** / p95 **`0.585 ms`**, throughput **`142.88 MiB/s`**, peak WS **`4.84 MiB`** | [NRC_03_BACKEND_CHECKPOINT.md](NRC_03_BACKEND_CHECKPOINT.md) |
| **Packaged Electron Handshake** | **`111.92 ms`** (`openMs: 0.60 ms`, `activeEndpoints: 3`) | [packaged-enabled.json](../../qa/logs/nrc04/packaged-enabled.json) |
| **Packaged WASAPI Shared Clock** | First nonzero clock **`52.88 ms`**, Utility Process WS **`65,804 KiB` (~64.26 MiB)**, CPU `0%` | [packaged-enabled.json](../../qa/logs/nrc04/packaged-enabled.json) |
| **Direct Addon (Node host)** | First clock **`13.59 ms`** (16/44.1), **`13.78 ms`** (24/192); RSS `~46.9 MiB` | [packaged-addon.json](../../qa/logs/nrc04/packaged-addon.json) |

*(Lưu ý: ALAC Remote Range vẫn giữ tại baseline NRC-01: 4 Range reads / `645 ms` fast / `6.60 s` restricted vì NRC-03/04 chỉ xử lý nguồn cục bộ; tối ưu Remote thuộc NRC-05.)*

---

## 12–14. UI Integration, Crash Isolation & Fallback

- **Single Playback Ownership:** `AudioEngine` quản lý `activeTrackEngine` (`'existing' | 'native'`), pause/stop engine cũ trước khi cấp quyền cho engine mới, giữ nguyên vị trí và trạng thái `paused` (không tự phát khi đang Pause), lọc `playbackGeneration` nghiêm ngặt.
- **UI Protected:** Home, Library, Playlist Gallery 7 cards, Focus Vinyl, Radial Lyrics, Glass UI và Mini Player không bị thay đổi bố cục. `SettingsPage` chỉ hiện mục **Native Audio Output (Experimental)** khi `capabilities.enabled === true`. `AudioLabPage` bổ sung dải **Signal Path** gọn trung thực.
- **Crash Isolation:** `crash` (`exitCode 134`) và `timeout` retirement trên Utility Process đều được cô lập, phát `processFailure`, fallback về `Existing Engine`, worker kế tiếp khởi tạo sạch (`healthy worker after isolated failures: PASS`).

---

## 15–19. Regression Results, Artifacts & Protected Baseline

| Suite / Check | PASS | FAIL | SKIP | Ghi chú |
|---|---:|---:|---:|---|
| `cargo fmt --check` & `cargo clippy -- -D warnings` | PASS | 0 | 0 | Rust 1.100.1 offline/locked |
| `cargo test --offline --locked` (+ 2 `--ignored` fixture tests) | 12 | 0 | 0 | `not-core`, `not-audio`, `not-windows` |
| `npm run lint` (`tsc --noEmit`) & `npm run build` | PASS | 0 | 0 | `verify-build.mjs`, `docs:sync`, `codecs:verify`, `smoke:electron` PASS |
| Packaged `NOT NRC-04 Experimental.exe` (`disabled` / `enabled`) | 1 / 11 | 0 | 0 | [packaged-disabled.json](../../qa/logs/nrc04/packaged-disabled.json), [packaged-enabled.json](../../qa/logs/nrc04/packaged-enabled.json) |
| Node non-FFmpeg full suite (`74` files) | 323 | 0 | 4 | `phase667-fix4-transition-and-warmup.test.ts` `BLOCKED_ENV` (máy thiếu `ffmpeg.exe`) |
| Electron non-FFmpeg full suite (`74` files) | 323 | 0 | 4 | `phase667-fix4-transition-and-warmup.test.ts` `BLOCKED_ENV` (máy thiếu `ffmpeg.exe`) |

- **Experimental Build Path:** `qa/packaged/nrc04/win-unpacked/NOT NRC-04 Experimental.exe`
  - `NOT NRC-04 Experimental.exe` SHA-256: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3`
  - `app.asar` SHA-256: `0C1D67602BB1746F4BC740506189E9A892A35791D311A2B0F7733B7AB253D318`
  - `resources/nrc04/addon.node` SHA-256: `630B9901115BEAB8DAA7BAB064D2B6CF5FCACDBA88942F0DE3D652D567B7D9C6`
  - **Cách kích hoạt:** Chạy `"qa\packaged\nrc04\win-unpacked\NOT NRC-04 Experimental.exe" --nrc04-native-audio` (mặc định không truyền cờ thì Native Audio hoàn toàn TẮT).
- **Windows Stable v1.0.0 (`release/v1.0.0/`) SHA-256 bảo toàn 100%:**
  - `NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1`
  - `NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092`
  - `NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E`
- **Android:** Không có source Android trong workspace; giữ nguyên `PAUSED`.

---

## 20–23. Remaining Physical UAT, Blockers & NRC-05 Proposal

- **Remaining Physical UAT:** Thực hiện theo [NRC_04_PHYSICAL_UAT_GUIDE.md](NRC_04_PHYSICAL_UAT_GUIDE.md) (`UAT-N01..UAT-N13` trên laptop 8 GB, USB DAC thật, Bluetooth, hotplug unplug/replug, device busy, sleep/resume, 60-min soak, và đo S/PDIF/digital output nếu muốn chứng nhận `HARDWARE_OUTPUT_VERIFIED`).
- **Remaining Blockers:** Thiếu phần cứng DAC vật lý & `ffmpeg.exe` trong môi trường lab hiện tại (chỉ ảnh hưởng `phase667-fix4-transition-and-warmup.test.ts` cũ).
- **NRC-05 Proposal (Conditional — chưa triển khai):** Nghiên cứu & tối ưu Intelligent Buffering bằng Rust cho nguồn Remote HTTPS / ALAC Range (giảm 4 Range reads / `6.60 s` restricted profile ở NRC-01) và PCM ring adaptive read-ahead khi phát Hi-Res trên mạng yếu, giữ nguyên xác thực Connect & `X-DoReMi-Source-Revision`.
