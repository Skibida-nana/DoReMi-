# NỐT 2.0 — MASTER EXECUTION PLAN
## Product Evolution · Native Architecture Migration · Stable Release

Ngày lập 26/12/2026 (VN) | Revision 1.2 (M03 Gate G03 Complete: `M03_TECHNICAL_PASS_PHYSICAL_PENDING`, 2026-12-27) | Design Direction: `NỐT DESIGN EVOLUTION` (`NOT_2_0_DESIGN_HERITAGE_LOCK.md`). Đây là kế hoạch, không phải kết quả chạy hoặc PASS.

## 0. Quyết định điều hành

- Windows: chuyển bản kế nhiệm Stable sang **Tauri 2 + Rust**, bỏ Electron và Node runtime khỏi sản phẩm cuối. Giữ React/TypeScript cho UI; Node dùng ở môi trường build/test, không phải runtime phát hành.
- Android Phone: giữ Kotlin + Media3 và ABI/JNI đã hoạt động, dùng chung Rust core từng phần sau khi test tương thích. Không buộc thay shell sang Tauri Mobile hoặc bỏ Media3 trong cùng đợt. Tauri Mobile spike nếu có nằm ngoài đường găng.
- UI: NỐT Listening Room, album-first; Standard/Focus Vinyl/Orbital có mục đích riêng. TasteSkill cho art direction, Unslop cho audit/polish. Anti đọc đúng SKILL.md đã cài thật và ghi phiên bản/phần áp dụng. Không tự copy đối thủ hoặc đánh đổi audio/UX lấy hình ảnh đẹp.
- Product: hoàn thiện core, sau đó thử Moments MVP và Adaptive Library MVP có phạm vi giới hạn. Giữ feature mới khóa mặc định đến khi qua gate. Không đưa WAN, Drive, Recap, recommendation/advanced audio chưa chứng minh vào candidate mặc định.
- Chạy các lane song song và kiểm thử nội bộ từng phiên; một lần owner chọn concept, một đợt UAT tổng trên binary thật. Không cần xin duyệt routine mỗi commit. Owner chỉ cần hỗ trợ thiết bị/DAC, key/quyền, scope delta hoặc blocker thực sự.
- Không xóa dữ liệu/gói cài cũ, reset --hard, force push, ghi trực tiếp DB production. Không public release/publish nếu owner chưa cho phép.

## 1. Baseline và phạm vi kế thừa

| Nền tảng | Ref và bằng chứng đang có | Điều chưa xác nhận |
|---|---|---|
| Windows Stable | v1.2.0 / daf0901; sổ kiểm kê ghi owner UAT 39/39; Wave 1 bảo toàn 8/8 artifact và hash DB production | HEAD local hôm nay, ký installer; giữ nguyên Stable |
| Windows Host v2 Clean | fix/windows-host-v2-clean-baseline / 990af83 theo sổ; gốc 1f62719; báo cáo có ref trung gian 91d6f5c; 46/46 targeted; Node/Electron mỗi suite 488 PASS, 0 FAIL, 14 SKIP | Reconcile HEAD tại M00; chưa packaged/physical clean candidate |
| Android Phone | RC14-hotfix.2 versionCode 10116 / 9e097bd; TS 77 PASS/1 FAIL MiniPlayer; Gradle debug/unit PASS | Honor NOT_RUN (0 thiết bị ADB), chưa xác nhận APK release mới |
| Rust | native/Cargo.toml snapshot 1f62719: not-audio (Symphonia FLAC/ALAC/WAV...), not-core, not-windows (N-API cdylib + windows APIs) | HEAD local và tách rlib cần audit |
| Quyết định mới | Owner đồng ý cải tổ UI/UX, Tauri 2 + Rust và Stable | Chưa có kết quả build 2.0 |

Nguồn:
- Sổ kiểm kê: https://chatgpt.com/library?file_id=libfile_f313f908798c8191855b431304710f93&account_id=personal
- Wave 1: https://chatgpt.com/library?file_id=libfile_b88ce4e3ccf88191bbacd038f702dfd3&account_id=personal
- Research: https://chatgpt.com/library?file_id=libfile_e25438b231088191891161512bcbcebf&account_id=personal
- Windows guide: https://github.com/Skibida-nana/DoReMi-/blob/1f62719ff627a4bae094182cb10c3dd408d58fb5/docs/USER_GUIDE.md
- Protected contract: https://github.com/Skibida-nana/DoReMi-/blob/d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a/docs/release/NOT_PROTECTED_FEATURE_CONTRACT.md
- Cross-platform contract: https://github.com/Skibida-nana/DoReMi-/tree/d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a/docs/cross-platform
- Tauri: https://v2.tauri.app/concept/architecture/ ; https://v2.tauri.app/develop/calling-frontend/ ; https://v2.tauri.app/security/capabilities/ ; https://v2.tauri.app/plugin/updater/ ; https://v2.tauri.app/distribute/windows-installer/

M00 đọc CURRENT_STATE, NEXT_TASK, issue ledger, T01–T08/technical appendix v0.3, source thật; reconcile nếu có mâu thuẫn. Không lặp công việc đã chứng minh PASS ở đúng ref. Không dùng test count lịch sử để claim binary mới. Android remote từng trỏ local Windows: xác minh remote trước khi push, giữ checkpoint Android riêng.

| Lớp | Phạm vi | Gate |
|---|---|---|
| MUST/protected | Local playback + codec đã hỗ trợ, queue/shuffle/repeat/autoplay, session restore, library/playlist/search/metadata/backup, native audio đã duyệt, MiniPlayer, lyrics, 3 modes, Gallery R19, tùy chỉnh đã duyệt, Windows Host/LAN + Android client; setup/portable/single instance/updates theo contract | Parity thật theo nền tảng; Android không ép parity chưa từng duyệt. |
| MUST/correction | STG0-03..14 và 16 theo scope, quyền tài sản, migration, responsive/lifecycle/reconnect/QR/waveform | 0 mandatory FAIL/NOT_RUN trước Stable. |
| NEW/gated | Moments MVP; Adaptive Library MVP (identity, local exact copy/Host source resolve, trạng thái nguồn) | M07 kỹ thuật + validation. Chưa đạt thì khóa, preserve code/data, ghi delta. |
| DEFER/conditional | WAN, Drive, Recap, advanced audio/recommendation chưa chứng minh, full handoff, full offline mirroring | Candidate mặc định khóa. Drive/Recap đã có trong Windows Stable phải port và PASS hoặc owner duyệt rõ chênh lệch của 2.0; không phá 1.2.0. |
| OUT | Car/TV/Tablet/iOS, catalog/ads/social, mode thứ tư, NAS/SMB/Jellyfin/Navidrome mới, DSD/SACD/Auto EQ/USB DAC nâng cao chưa duyệt, full P2P | Không mở rộng tự phát. |

Việc owner đồng ý migration thay đổi scope framework migration trước đây cho 2.0, không hủy mọi feature freeze. Bản successor Stable phải đạt MUST và mọi chênh lệch được xác nhận. Pilot giới hạn không được gọi là full parity.

## 2. Kiến trúc & hợp đồng

Cấu trúc đề xuất, điều chỉnh theo source thật:
1. not-audio: decoder/DSP/PCM/buffer/analyzer; không Node/JS.
2. not-core: domain contracts, playback/queue/session, stable identity, error/config/resource policy.
3. Windows audio: tách WASAPI logic khỏi lớp N-API thành Rust library tái sử dụng. Legacy N-API giữ ở baseline, không link vào Tauri target. Không viết lại decoder đã PASS.
4. Storage/library: SQLite Rust layer (rusqlite chỉ là ứng viên, chọn bằng POC), metadata, incremental scanner/index/pagination, file watcher, transaction + backup.
5. Connect service: async discovery/auth/session/streaming/range/seek/control/cache; đánh giá Tokio/Axum sau contract/POC.
6. src-tauri: commands/channels, window/tray/media integrations, packaging, capability policy.
7. Android: Kotlin lifecycle/MediaSession/Media3/SAF permissions, Rust JNI ABI versioned, một player authority.
8. Shared renderer React/TS, platform adapters theo build và API typed hiện có (LosslessDesktopApi/abstraction thật). UI view state derive từ service, optimistic actions phải có xác nhận/rollback, stale guards.

Rules:
- PCM/decoder/DSP native: audio callback không block IO/log/DB/network. Bounded buffers. Không đẩy PCM thô qua WebView. Native FFT/downsample, static waveform khác realtime spectrum. Commands request-response, Channel bounded/coalesced telemetry, event nhỏ cho state. Track ID/seq/generation chống stale; unsubscribe, stop animation khi ẩn, reduced motion.
- Stable Track ID không gắn URL/path. Source ID khác recording/edition ID; exact-content byte hash có thể cache và dùng khi cần, không full hash mọi file không đo. Không auto merge vì giống tên/artist/duration; live/remaster khác. Byte hash khác không kết luận khác bản thu; relink rõ ràng. Không chọn bản thay thế chưa xác minh identity/quyền.
- Một queue/session authority trên mỗi thiết bị. Host phục vụ catalog/stream/suggestion; Windows local độc lập. Resolve endpoint tại play/seek. Host/device ID & credential persistent tách IP. Revoke fail-closed, reconnect không reenrol, cancel/backoff bounded. Mất mạng không giả connected. Không claim chuyển nguồn giữa câu nhạc liền mạch nếu chưa đo.
- Security Tauri: whitelist capability/command/filesystem scope; không wildcard shell/fs hoặc remote privileged web content. CSP, validate input/auth ở backend; không log token/secrets. Feature gate chặn route, direct invoke, deep link, service, HTTP/API; UI hidden chưa đủ.
- DB: profile legacy/Host clean/Tauri UAT riêng; clone bằng backup API hoặc đóng sạch/checkpoint WAL phù hợp. Atomic migration/validate before switch, checksum/counts/order/IDs/source untouched. Forward-only v14 rollback bằng backup v1.2.0, không ép downgrade. Credential dùng OS secure storage/reprompt rõ ràng nếu cần. Không mở production bằng UAT.
- Kiểm package/runtime Tauri không Electron/Node; dev deps có thể giữ ở legacy adapter. WebView2/system runtime hợp lệ. ADR ghi alternatives, POC, benchmark, rủi ro và rollback; không thêm dependency/framework tùy ý.

## 3. Các phiên chạy và phối hợp

Mxx là một phiên triển khai có scope, test, commit checkpoint. Một phiên có thể tách lane hoặc tiếp tục sau quota. Không cần tạo RC/public release mỗi phiên.

| Phiên | Nội dung | Phụ thuộc / song song | Gate output |
|---|---|---|---|
| M00 | Baseline, repo/data safety, đo chuẩn | Bắt đầu | Manifest, traceability, benchmark |
| M01 | Hợp nhất ổn định backlog cũ | M00; UX research bắt đầu | Clean reference có evidence |
| M02 | Tauri POC + ADR + contracts | M01; U02 concept song song | Technical/design GO |
| M03 | Native audio & desktop shell migration | M02 | Audio/shell parity |
| M04 | Rust data/library & playback domain | M02; song song M03 | Migration/integrity/queue |
| M05 | Rust Host–Client + Android integration | Contract M02, tích hợp sau M03/04 | LAN/Android parity |
| M06 | Full UI/UX 2.0 | Prototype M00–02, tích hợp M03–05 | UI functional + visual parity |
| M07 | Moments + Adaptive Library MVP | M04–06 | Gated experiments |
| M08 | Integrated regression, soak, benchmark | M03–07 | Release-ready code |
| M09 | Packaging, updater, compliance | M08 | Immutable RC artifacts |
| M10 | Combined Physical UAT + verdict | M09 | Stable GO / no-go |

Anti primary UI/Android (M01/M05/M06), Android Studio/ADB/emulator/screenshot. Codex primary Rust/architecture/tests/CI (M02–05/M08–09). M00/M07/M10 phân theo file ownership. Một integrator khóa IPC/ABI/API/schema, merge, final build. Người review khác người viết khi có thể. Worktree riêng theo phạm vi thực tế; không cùng sửa player-store/connect-store/schema cùng lúc. UI prototype mock rõ ràng và loại bỏ mock production trước merge. Nhánh ví dụ: feature/not-2.0-integration, feature/not-2.0-tauri-core, feature/not-2.0-data, feature/not-2.0-connect, feature/not-2.0-ux, feature/not-2.0-android, tên chốt M00. Không đổi main/tag Stable.
Hết quota: lưu WIP checkpoint/diff, ref, log cuối, file ownership, blocker, NEXT_TASK, build paths và test status. Agent kế tiếp đọc handoff, git status/diff, targeted test, tiếp đúng phiên. Không claim agent khác đã chạy nếu thiếu artifact/log. Gate FAIL không merge vào nhánh đạt gate.

## 4. Thực thi chi tiết từng phiên

### M00 — Baseline & readiness
**Việc làm**
- Xác minh repo/worktree/remote/tag thật (đường dẫn G:\Source code DoReMi và G:\NOT-Android-Phone chỉ tham khảo). Đọc state/next task/contracts/rights/roadmap, rà PoC Tauri nếu có, loại IPX renderer từng bỏ. Không phá WIP.
- Toolchain inventory Rust MSVC, Windows SDK/build tools, WebView2, Node, Android SDK/NDK/Gradle/ADB; phiên bản, lockfiles, provenance, dung lượng/backup. Không tự update hàng loạt.
- Hash Stable artifacts; backup DB/profile nhất quán, clone và restore thật; schema/counts; APK cũ và signing lineage. Thiết bị Android backup theo khả năng OS, không root/bypass.
- Feature traceability từ F/L/UI/A/C/M: platform, behavior, old ref/evidence, new test ID, scope MUST/defer, delta; mapping T01–T08 v0.3. Lập rights ledger và test fixture có quyền/synthetic.
- Đo baseline packaged Windows/Android; emulator trước, Honor nếu ADB sẵn; đo cùng dataset/mạng/hardware theo mục 6. Ghi lỗi baseline, NOT_RUN nếu thiếu thiết bị.
**G00:** ref/hash/restore xác minh; production không đổi; suite cũ có log trung thực; baseline method chốt; backup/rollback bắt buộc trước đổi shell. Honor/DAC thiếu chỉ block test vật lý liên quan, không cản phần độc lập.
**Xuất:** BASELINE_MANIFEST.json, FEATURE_TRACEABILITY.csv/md, BENCHMARK_BASELINE.csv, RIGHTS_LEDGER.md, ADR-000_SCOPE.md, run M00.

### M01 — Consolidated stabilization kế thừa Wave 2–5
**Việc làm**
- STG0-05/15: remote FK/stable track identity, playlist giữ qua rescan/relink/backup restore, remove chỉ đúng scope; profile schema v14 và rollback clone.
- STG0-03/04/07/10/11: queue resolve endpoint hiện hành, stale guard; DHCP/discovery/mDNS re-resolve; state connecting/connected/reconnecting/offline/disconnected/revoked; forget/revoke/probe; sửa shared fallback ảnh hưởng LAN, WAN vẫn khóa; reconnect 5 kịch bản bằng token cũ.
- STG0-06/12: waveform endpoint sạch, no hardcode FFmpeg, timeout/cache/cancel/stale guards; tái hiện TS 77/78 mini-player-live-waveform FAIL; sửa behavior hoặc test sai có chứng cứ, không weaken assertion; Mini prev/next/live waveform đúng.
- STG0-08/13: Media3 background/focus/wake/notification/position, shuffle chống lặp, debounce, QR camera/image error exit, timestamp/landscape, controls. UI chỉ sửa lỗi thực tế, polish 2.0 ở M06.
- STG0-09/14: third-party notices/rights; isolate unreviewed assets (không tự xóa); gate WAN/Drive/Recap ngoài scope; test route/deep link/IPC/service/API; không tắt ở Stable. STG0-16 physical nếu sẵn Honor/DAC, không đổi NOT_RUN thành PASS.
- Running commands theo script thật đã có ở báo cáo: Windows npm run lint, verify:sqlite, build, smoke:electron, codecs:verify, docs:sync, npm test, npm run test:electron, cargo test --manifest-path native/Cargo.toml --locked --workspace. Android npx tsc --noEmit, npm run build:android:assets, gradlew.bat testDebugUnitTest assembleDebug tại Gradle root, TS regression đúng suite. Packaged smoke tách dev; FFmpeg only approved path, không lẫn installer.
**G01:** targeted + mandatory regression 0 FAIL, packaged Windows/Android build có evidence, emulator trước Honor; check L/N/A/D/U/S tương ứng. Lỗi đặc thù Electron cần thay thế phải có failing reproducer, ADR, owner/integrator mapping tới M03–05; không coi PASS. Không cần public release trung gian.
**Xuất:** LEGACY_FIX_LEDGER.md, regression logs, Windows packaged reference, Android APK/ref/hash, checkpoint, residual risk.

### M02 — Architecture spike & concept (song song)
**Codex kỹ thuật**
- Scaffold Tauri 2/Vite trên worktree riêng, UAT profile/identifier riêng, pin lockfile. Render shared UI qua typed adapter. Dev + packaged NSIS/portable smoke, WebView2 and permission scopes.
- Link native Windows audio logic tách N-API; thử FLAC/ALAC fixture, play/seek/next, WASAPI shared/exclusive nếu có hardware, PCM compare/analyzer Channel, no WebAudio workaround. Test audio fallback/error.
- SQLite read-only clone/query/paging; select migration strategy transaction. Rust LAN proof với Android compatibility target: catalog, Range/seek, actual audio, revoke. No WAN.
- Desktop shell proof: file open, single instance, tray/minimize/restore, media shortcuts, asset/media URI scope, packaged no Node runtime. Contracts error/version/type/serde/commands/channels; consumer tests; ADR audio/DB/network/Android/updater.
**Anti U02 UX**
- Đọc installed Unslop/TasteSkill SKILL.md/references thật, record names/version; nếu không tìm thấy báo rõ. Audit screenshots build đang chạy (PC/Honor/emulator) và source/flow; không sửa Stable.
- Ba concept gốc cho Home, Library, Standard/Vinyl/Orbital, Connect; stress long VN title, themes, landscape. Đánh giá usability/identity/density/perf; chọn 1 và owner duyệt direction/delta Windows protected. Không clone UI đối thủ.
- Tokens typography/color/spacing/radii/focus/touch/icon/gesture, responsive/contrast/motion, loading/empty/error/offline & reduced motion. Mock fixture only prototype, không thêm animation lib vô cớ.
**G02:** packaged spike independent, native audio play/seek đúng, DB clone read đúng, actual LAN stream/seek in POC, profile an toàn, interface/ADR reviewed. Nếu WASAPI/stream/installer blocker, giải quyết spike trước migrate hàng loạt. Core có thể tiếp tục khi concept chờ duyệt; UI production chỉ khi owner duyệt concept/delta.
**Xuất:** POC binary/log/manifest, ADR-001..005, CONTRACT_MATRIX.md, DESIGN_DIRECTION.md + 3 concept, NOT_DESIGN_SYSTEM.md, approval decision.

### M03 — Rust audio & desktop shell parity
**Việc làm**
- Link not-audio/not-core/Windows reusable library trực tiếp, bỏ N-API khỏi Tauri target. Giữ FLAC/ALAC/WAV/MP3/AAC/OGG/Opus theo actual supported codec matrix (Symphonia manifest không bao hết). Preserve fallback có quyền/codec manifests; không claim từ extension. No unnecessary decoder rewrite.
- Native playback transport plus WASAPI Shared/Exclusive, output device change/fallback, EQ/DSP/replay gain/fade/audio info đã nghiệm thu. Bounded buffer/worker; no blocking audio callback. Authority domain M04 hợp đồng. Rust PCM fixtures/reference compare, true output/hardware test separate; no bit-perfect claim từ UI sample rate.
- Tauri adapter thay contextBridge/ipcRenderer, desktop window/tray/minimize/single instance/file assoc/media controls/mini/fullscreen/resize theo protected scope; profile & permission scoped media URI. Event/state order track IDs.
- FFT/spectrum/static waveform/seek, actual data vs placeholder; rate-limit and cleanup channels, stop hidden rendering; no stale spectrum/lyrics. Android JNI changes chỉ có provenance và regression.
**G03:** A01–A10, R01–R02; correct codec/seek/state/output, audio not blocked; no crashes; Tauri target no Electron/Node runtime; packaged shell smoke. Hardware NOT_RUN block final relevant claims.
**Xuất:** AUDIO_PARITY.md/capability matrix, PCM evidence, shell parity, Rust logs, ref/build.

### M04 — Rust library/data & playback domain
**Việc làm**
- Audit schema/version/indices; migration map on clone: IDs/album/artist/source/playlist order/favorites/metadata/artwork/lyrics/theme/EQ/session/history/recap/config. Credential secure migration or explicit reprompt. File source never mutate. Source version intact, distinct UAT profile. SQLite transaction/retry/busy, backup API/integrity_check/foreign_key_check; entry, partial failure rollback, repeated import idempotent; verify counts/IDs/checksum and mapping.
- Scanner metadata/incremental watch/relink/missing/excluded, search Unicode/no accents, album/multidisc, pagination and virtualized UI API. Correct remove semantics (never delete originals by default); no mass full rescan on start. Fixtures >=1k/10k tracks or dataset recorded; benchmark query/scanning.
- Authoritative queue/session: track IDs + source, endpoint resolved at play; deterministic shuffle cycle, repeat/autoplay/persist/restore and device isolation. Expose typed service; no dual authority or UI state drift.
- Adaptive foundation: stable identity across rename; exact-copy matching hash lazy/cache; unknown/different master separate; no automatic substitution uncertain.
- Failure injection disk full/read-only/corrupt fixture/mid-migrate, restore clone; 0 loss of data or playlist order. Tests use authorized fixture; no shared private music in CI.
**G04:** L01–L09, A03/A04, R03; 0 missing/sai mapping MUST; source hash unchanged; retry no duplicates; migration/rollback verified; query/scan performance + audio unaffected.
**Xuất:** DATA_MIGRATION_MAP.md, fixtures/tests, restore check, queue contract, benchmark raw.

### M05 — Rust Host–Client + Android integration
**Việc làm**
- Port Host HTTP/Range/seek/auth/discovery/catalog/control/waveform/cache with current wire contract (v1/v2 compatibility where required). Host playback independent; bounded async worker/timeout/cancel, endpoint resolve per play/seek; no hardcoded FFmpeg or WAN in candidate.
- Persistent device ID/credential, IP metadata mutable, reconnect backoff/cancel/revocation, explicit disconnect/forget, mDNS/QR camera/image/JSON/manual alternatives. UI progress/failure reason/action; no stale badge. Revoke fail-closed, no token leak (redact logs).
- Android Kotlin/Media3 MediaSession background/focus/permissions/position/notification; Rust JNI supported ABIs, artifact source SHA+lockfile provenance; shared assets. Actual playback authority Media3, backend contract. Test process death, lock/unlock, rotate, network changed; QR error cancellation, late response guard.
- Compatibility matrix old Stable/Host clean/new Tauri with legacy/new Android per approved contract; test actual pairing, catalog/artwork/lyrics, stream seek/next/shuffle/autoplay, playlist/queue retention & device isolation. Retest 24h token reconnect, restart app/Host, IP/DHCP change, Wi-Fi away/back, offline/revoke, explicit disconnect should not reconnect, duplicate Host not created. If WAN disabled, 4G shows unavailable not connected; direct endpoint deny. Concurrent PC playback unchanged. 2 clients if supported. Host waveform failure fallback doesn't block audio.
**G05:** N01–N12, D01–D05; actual audio tests and token persistence; 0 duplicate device/wrong track/credential leak. Emulator then Honor; 24h actual elapsed. NOT_RUN physical blocks corresponding final gate, not independent UI code.
**Xuất:** CONNECT_COMPAT_MATRIX.md, AUTH_STATE_TABLE.md, logs, Rust/Android ABI manifest, APK test ref/hash, issue updates.

### M06 — Full UI/UX 2.0 implementation
**Việc làm**
- Approved tokens + original design across all screens; screenshots before/after real builds; Unslop redline + TasteSkill per screen, owner-approved direction R19 protected behavior. No generic dashboard or blanket motion. Only authorized artwork/fixtures.
- Home/Editorial Gallery: album-first, resume, curated personal playlist/Gallery seven cards Windows; avoid redundant stats/feed. Library: artworks, album/artist/tracks/folders, search no auto keyboard until action, tap artwork/play & artist/detail, back once, preserve scroll, proper states.
- Standard artwork balanced, static waveform seek, progress, title and control spacing; mode settings relevant, Hide UI no accidental exit. Mini prev/next + real waveform. Focus Vinyl distinct, disc position/artwork rings, lyric placement legible radial Windows and adaptive Android, no spectrum/controls clash. Orbital distinct 360° realtime ring and horizontal wave where appropriate; lyrics toggles, no fake data. Swipe modes/down exit as approved + accessible alternatives, statusbar hidden immersive and restored.
- Connect onboarding QR primary and alternatives accessible, progress/error/cancel/offline/reconnect real state; settings grouped by device/mode. Audio Lab honest signal path/EQ; theme light/dark/system contrast, avoid default flash, VN/EN/greeting if in approved scope.
- Desktop resize/fullscreen/scales 100/125/150%; small emulator and Honor actual portrait/landscape; keyboard/safe areas, long title/lyrics, focus/target 48dp preferred Android, reduced motion. Correct render cleanup/scroll, no expensive effects in background. Mock removed production before integration; profile runtime performance.
**G06:** U01–U12, P01/P02; actual screenshots Android 3 modes × 2 orientations × 2 themes (12 minimum), Windows scales/fullscreen; 0 overlap/cut/hidden controls/flash/stale settings. Functional regression, independent review. User concept approval is not physical PASS.
**Xuất:** design system/component & route map, UI_UX_AUDIT.md, actual build screenshots, perf/accessibility review, ref.

### M07 — New product value MVP (flagged)
**Moments:** stable recording/track ID, timestamp ms, optional label. Save from waveform gesture + accessible alternative, marker, browse/edit/delete/jump, backup, paired sync when identity/auth correct. Metadata only; optional pointer to existing lyric time, not clip export/fetch lyrics/AI/social. Offline edit conflict/deletion/version policy; missing/different master warning; marker stays correct after seek/move, no impact full-song playback. Validation: 5–8 target testers or 7-day owner diary; proposed ≥3/5 voluntary reuse, ≥2 revisit, compare favorite+seek task. Owner-only evidence cannot establish market demand. MVP must have zero data loss and no material UI/perf regression.
**Adaptive:** merged local/Host list when contract supports it, choose authorized verified exact local copy otherwise Host; show availability/reason/request action. Exact duplicate vs tracks with identical name/different master; no silent transcoding/download or auto substitution uncertain. Resolve at next play/seek, do not claim seamless mid-song failover until measured. Preserve queue/playlists/ID across missing source and relink; revoked source inaccessible. Full offline mirror, cross-device session handoff/mesh are not included automatically; spike only with scope approval.
**G07:** X01–X08 + validation report. Flag on only for candidate after approved capability/UX/perf. If experimental fail, gate all layers, preserve data and report DEFER; core identity defects fix regardless. No USP validated claim without data.
**Xuất:** FEATURES_VALUE_TEST.md, flags/validation results, tests/data contracts, decision BUILD/DEFER.

### M08 — Integrated regression & measured optimization
**Việc làm**
- Merge gate-proven commits, inspect dependency changes; map legacy Electron tests to Tauri/Rust/domain/UI coverage; document duplicate/replacement/skips, no test-count parity. Locked Rust tests/fmt/clippy (document approved exceptions), TS lint/build, unit/integration/e2e, packaged smoke, Android Gradle/instrumentation/emulator/physical. Clean CI build. Proposed new scripts are created in M02/M08 and recorded, not assume they exist.
- Soak planned ≥2h mixed playback PC + Android/Host, ≥30 min screen locked/rotation, 100 track/seek operations, actual 24h reconnect. Inspect memory growth, CPU, p95, dropped/underrun, crash/ANR; fault injection host/network, corrupt/disk-full fixture, stale event, retries. No fake PASS.
- Profile measured bottlenecks: Rust allocations/scanner indexes/query, buffer/cache bound, channel throttling, JS offscreen render, decoder latency. Audio PCM unchanged. No rewrite just for Rust ratio.
- Full relevant/critical regression after changes; no untitled SKIP. No untriaged severity-high issues. Remove dev endpoints/mocks/debug overlays from package; compare same test setup. Re-run benchmark after final fix.
**G08:** P01–P06 + all critical functional tests; 0 mandatory FAIL and no Sev0/1 unresolved. Bench method and budgets section 6. Code freeze after pass.
**Xuất:** INTEGRATED_REGRESSION.md, BENCHMARK_BEFORE_AFTER.csv/raw logs/process tree, soak evidence, issue ledger, candidate ref.

### M09 — Packaging, migration, update & rights
**Việc làm**
- Version based on verified tags/versionCode; candidate IDs RC.N, git ref/SHA clean or explicit, artifacts SHA-256, changelog/README/USER_GUIDE scope/limitations. Stable 1.2 preserved.
- Tauri NSIS/portable if protected, WebView2 availability/offline install policy, no dev dependencies/Node/Electron bundled; clean machine/VM restricted account if supported; start menu/taskbar/file assoc/single instance/protocol/portable data/uninstall rules. Package codecs/rights verify, no secrets/unreviewed assets. Record WebView2 version.
- Old Electron -> Tauri explicit migrate first run to fresh profile: backup, copy/map/validate, atomic switch or cancel, retry after partial failure; rollback source & old installer. Test empty and actual clone, upgrade over existing only with confirmed policy. No overwrite production DB. Android APK same package/signing lineage/versionCode for in-place; missing key -> block actual upgrade (no bypass).
- Transition may require full installer once, explicit manual/approval. Preserve subsequent incremental/delta user requirement: signed manifest/artifact, download delta when applicable, full fallback with consent, interrupted retry/recover, no silent downgrade, data integrity. Stock Tauri updater packages are signed but not guarantee existing differential logic. Test rcA->rcB, bytes downloaded, wrong hash/signature rejection, wrong platform/version, interrupted update, rollback/restart. If delta not ready, report limited manual/pilot only with owner-approved exception, parity not PASS.
- Updater signature distinct from Windows Authenticode and Android APK signing; keys protected. Internal unsigned vs public release distinct. Rights based on actual Cargo/NPM/Gradle/FFmpeg/codec/asset inventory; Symphonia MPL notices/source info, ALAC NOTICE and transitive attribution audit per ledger; unchecked assets excluded from bundle, not silently delete source.
- Gate WAN/Drive/Recap etc across route/bridge/service/API/deep link, preserve data. CI clean build/provenance; run exact packaged binary. Do not publish externally before owner authorizes.
**G09:** R01–R10, S01–S04, final mandatory packaged smoke, update/migration/rollback & scope negative tests. Signing/rights incomplete = release blocker pertinent scope. Build once and keep distinct immutable candidate path, not overwriting same RC.
**Xuất:** Windows installer/portable/APK candidate + manifest exact paths/hash; migration/rollback guide, notes/SBOM/update proof, UAT sheet populated.

### M10 — Combined physical UAT & release verdict
**Việc làm**
- Hand off immutable artifacts/version/ref/hash, device/network/OS/WebView2/DAC, old Stable rollback. Anti emulator before physical Honor ADB; capture logs/screenshots/timing; owner subjective audio/UI and real 24h reconnect, DAC/PC scenarios with hardware; one combined checklist.
- Execute mandatory UAT sections and traceability. PASS/FAIL/NOT_RUN/BLOCKED/N/A with reason/evidence. No owner PASS inferred. 
- Fail: freeze candidate, issue triage (section 5); fix branch, targeted+impacted+critical smoke; full suite if data/audio/protocol/runtime/packaging shared changes; RC.N+1 new hash. Re-run mandatory critical and affected tests on final build; only carry evidence for unchanged result with traceable reason and owner agreement. Never retroactively mark failing RC PASS.
- Pass: verify same binary hashes; if rebuild/signing metadata changes, rerun relevant packaged/update/signature/smoke gate. Update CURRENT_STATE/NEXT_TASK, README, USER_GUIDE, changelog, feature inventory, release report. Owner authorization before GitHub Release/public push/tag.
**G10:** STABLE_GO (approved scope, all MUST PASS, no Sev0/1, perf/rollback/rights/signing appropriate), LIMITED_PILOT (owner-approved safe exceptions; not full Stable), NO_GO. No mandatory NOT_RUN/BLOCKED. Any change after test invalidates affected evidence.
**Xuất:** final checklist & verdict, immutable manifest, release notes/known limits, upgrade/rollback instructions.


## 5. Quy trình một phiên chạy (bắt buộc)

### 5.1 Before / During / After
1. **START:** đọc CURRENT_STATE/NEXT_TASK, master plan, ledger/contract liên quan, run trước; git status/diff/ref/remote; bảo toàn WIP. Chốt scope ID, file ownership, gate, thiết bị và preconditions. Chạy targeted pre-test; log các baseline FAIL trước edit.
2. **EXECUTE:** tái hiện và fix/implement từng task; viết test trước hoặc song song; branch/worktree riêng, commit nhỏ theo issue, không xóa test, không sửa không liên quan, không thay build/dependency để lách lỗi. Chạy lint/unit/domain/contract relevant sau mỗi nhóm. Với UX, chụp actual before/after và test interaction.
3. **INTEGRATE:** test consumer/producer cùng contract; chạy cross-platform targeted smoke, packaged/dev phân biệt; verify profile isolation. Gate phụ thuộc phải đạt trước merge.
4. **VERIFY:** dùng fixture/actual test, chạy gate list theo Mxx. Ghi command, cwd, ref, exit code, counts PASS/FAIL/SKIP/NOT_RUN, duration, output/evidence paths, hardware. SKIP có lý do + issue, không tính PASS. Build immutable artifact if gate demands.
5. **CLOSE:** generate run report, update feature traceability & ledger, CURRENT_STATE/NEXT_TASK nhỏ gọn, commit checkpoint (PASS hoặc WIP). Integrator review diff/test/evidence; gate state PASS/FAIL/BLOCKED/PARTIAL. Nếu FAIL/BLOCKED, mở issue và chỉ chạy task độc lập; không đi tiếp công việc phụ thuộc. Báo PO concise summary, không bắt PO tự gỡ lỗi routine.
6. **RESUME:** agent tiếp theo nhận file handoff; verify ref/dirty diff/lockfiles, targeted smoke, tiếp đúng task. Không rebuild everything nếu có artifact đúng ref, không thay đổi có mục đích chỉ để tạo commit.

### 5.2 Mẫu RUN_REPORT (tạo mỗi phiên)
- Run ID: Mxx-rNN | date/time Asia/Ho_Chi_Minh | performer/reviewer | state | branch + start/end ref + dirty/worktree status.
- Objective/scope IDs; tasks DONE / NOT_DONE / OUT; inputs/previous gate.
- List files/crates/API/schema changes, decision/ADR and protected behavior touched.
- Test table: test ID, command/cwd/test ref+build hash, env/dataset, before/after, result, exit code, raw log path. Actual PASS/FAIL/SKIP counts. Physical NOT_RUN reason.
- Artifacts: exact path/version/build provenance/SHA-256, installer vs unpacked vs APK, CI job optional. No hash invented.
- Before/after benchmark/screenshot link; failure triage and remaining risks.
- Stable DB/artifact protection verification, backup/rollback ref.
- Gate verdict PASS/FAIL/BLOCKED/PARTIAL with criteria; next task/owner/file ownership and dependency; if user action needed describe consequence. 
- Keep final short: completed, metrics, defects, next run, action. Full evidence stored in source repo authorized path.

Suggested docs layout in project separate from source features: docs/not-2.0/{MASTER_EXECUTION_PLAN, CURRENT_STATE, NEXT_TASK, ISSUE_LEDGER, FEATURE_TRACEABILITY, CONTRACT_MATRIX, DECISIONS, RUN_REPORTS, QA, BENCHMARKS, RELEASE}; exact folder agreed M00. Raw logs/artifacts gitignored/archived with paths/hashes; no huge private audio/DB/secrets in Git. Retain existing project handoff and update pointers, do not fork contradictory canonical files. Each checkpoint references previous commit; no forced push.

### 5.3 Severity and response
| Mức | Ví dụ | Xử lý bắt buộc |
|---|---|---|
| Sev0 BLOCKER | Mất/corrupt DB, xóa file gốc trái contract, truy cập trái quyền, token leak, migration phá Stable/rollback | STOP affected run/release, isolate build/profile/service, preserve logs & backups, restore stable only via verified backup, escalate owner if data/rights risk; no further writes to impacted data. |
| Sev1 HIGH | Crash/ANR, treo phát, mất âm thanh/queue, lỗi kết nối lại core, sai bản thu, installer/update fail, regress bit-perfect hoặc codec required | Freeze dependent gate, root cause + targeted fix + integration + critical regression. No stable until fixed. |
| Sev2 MEDIUM | Một flow phụ lỗi, performance degrade, UI overlap ở supported layout, thiếu tính năng MUST | Fix trong run hoặc block affected feature/scope; MUST fail vẫn block final. Optional only defer with explicit rationale and proven gate; no hidden bug. |
| Sev3 LOW | Cosmetic nhỏ không ảnh hưởng task hoặc accessible use | Log, prioritize, owner-approved known nonblocking may defer. No silently labeled fixed. |

Issue states OPEN → REPRODUCED → ROOT_CAUSE_CONFIRMED → FIX_IN_PROGRESS → FIXED_PENDING_VERIFY → VERIFIED; BLOCKED/DEFERRED/NOT_REPRODUCIBLE separate. Record: ID (NT2-#### or existing STG0-xx), severity, scope, exact build/dev env, minimal repro/expected/actual, evidence, owner, dependency, root cause, fix commit, test IDs, verification ref, prevention/rollback, remaining limitations.

### 5.4 Playbook lỗi phát sinh — root cause, không vá vòng quanh
- Freeze failing build (SHA/ref), capture logs/screenshots/stack traces, reproduction steps. Compare old reference vs current to tag PREEXISTING / MIGRATION / UI / DATA / NETWORK / ENV / UNKNOWN (tags not final causes).
- Reproduce with smallest fixture and controlled conditions; check authority inputs/outputs at each boundary (UI → adapter → service → Rust/Kotlin → device/network/DB). Trace request/track IDs and seq; key secrets redacted. Identify first incorrect state, not last visible symptom.
- Add failing regression test before fix where practical; if hardware-only, write deterministic reproduction + evidence and derived automated unit test. Fix root cause centrally (contract/state/cache), no blanket catch, arbitrary retry, hardcoded URL, timeout increase, CSS offset or hidden control as workaround unless an explicit temporary containment with issue and expiry.
- Test negative cases and same flow twice; targeted green then regression of consumers. Any change to shared audio/IPC/ABI/queue/auth/schema/update/security triggers cross-platform regression. Data migration/streaming bug retest on fresh clone after rollback. UI bug screenshots + interaction; perf bug raw sample comparison.
- If two investigated hypotheses fail, stop random patches. Re-examine contract, bisect with isolated worktrees/fixture, request second agent review; if environment physically unavailable, mark BLOCKED with exact missing device/API/key, keep independent tasks moving. Never fabricate PASS.
- If a new dependency/feature delays critical path, ADR for remove/defer/rollback. Freeze scope, not user assets. If optional X tests fail, disable feature safely across all layers, retain user-created data and report known delta; if MUST fails do not downgrade requirement without owner approval.
- Rollback by revert to known-good ref/restore verified profile backup; not destructive git reset. If update changed schema, old binary uses original backup, never open incompatible forward-only DB. Verify hash, counts, launch, local/LAN smoke after restore. Do not rollback over new user changes without preserving them separately.

### 5.5 Lỗi điển hình và cụ thể phải kiểm
| Triệu chứng | Điểm kiểm | Tests/điều kiện đóng |
|---|---|---|
| LAN hôm sau không vào | persistent host ID/token, discovery after DHCP, endpoint refresh, state generation | N04–N08, N12; test thực 24h, không nhập lại code |
| Đổi bài mất 3–4s | log tap→command→resolve→first data→decoder buffered→first audible; local vs LAN; cache/wake | A04, N09, P01; tối ưu phần chiếm latency, p95 thật |
| MiniPlayer không có sóng | spectrum source/generation, listener lifecycle, actual data amplitude, render size | A10, U07; visual evidence plus test đúng |
| QR đứng Connecting | scanner callback, permission lifecycle, request timeout/cancel, state transition/error action | N02/N03; camera thật Honor + image/invalid code |
| Reload/lock/unlock treo | lifecycle thread/Media3 service/bridge, ANR trace, cancellation, resume persistence | D01–D05, P04; trace and repeated loops |
| Playlist trống/sai bài | SQL FK/source ID vs path/endpoint, migration transaction, lookup/map | L03/L06/L07/N09/N11; counts & exact order |
| Tauri UI trắng/không truy cập file | asset protocol/path/capability/CSP/WebView2 actual packaged env, no dev server assumption | R01/R02/S01; clean install and no dev deps |
| Âm thanh sai bit/sai output | decoder fixture, DSP bypass/unity gain, native PCM boundary, WASAPI output negotiation/fallback | A01/A02/A06/A07; hardware output measured if asserted |
| Update hỏng/Stable overwritten | updater signature, installer/profile identity/migration transaction, rollback checklist | R03–R10; failure injection & old stable launch |

## 6. Benchmark & Quality Budget

Tất cả số dưới đây là mục tiêu đề xuất, không phải kết quả đã đo. M00 chốt baseline và test conditions (không nới ngưỡng sau khi thấy kết quả xấu nếu không có ADR + owner). Nếu dataset/hardware khác phải ghi rõ, không so trực tiếp khi không comparable.

**Method:** cùng PC, Honor, DAC, màn/độ sáng, theme, file fixture, thư viện 1k/10k thực tế, mạng Wi-Fi/router (record RSSI/throughput/latency), power mode, WebView2 version, codec/bit depth. Cold start vs warm start riêng. Dùng packaged app, không dev server. 5 lượt cold start, ≥30 track switch local và LAN để report median/p95; ghi số mẫu/timeouts (timeouts tính failure, không bỏ mẫu). RAM/CPU after 10 min warm và khi idle/playing/immersive, lấy process tree gồm WebView2 liên quan (không chỉ main.exe), Android adb shell dumpsys meminfo/logcat/Perfetto nếu phù hợp. Pin: duration và điều kiện đồng nhất, đo ≥30–60 phút/số vòng, tránh kết luận khi thay đổi quá nhỏ so với noise. Package size installer/portable và installed size kể cả dependency cần tải WebView2 separately. Dataset hash, seeds, perf tools + raw CSV reproducible.
| Metric | Mục tiêu đề xuất / gate | Evidence |
|---|---|---|
| p95 tap→first audible Local | ≤1.0 s với fixture/thiết bị chuẩn. Không regression >10% so baseline đã tốt. | Timestamp actual audio start + samples; đừng dùng state UI làm tiếng đầu |
| p95 tap→first audible LAN | ≤2.0 s ở mạng test stable (baseline từng 3–4s owner report, phải đo lại). Không hồi quy nếu baseline đã nhanh hơn. | Split request→first bytes→decode→output; all failed starts |
| Startup | Aim giảm ≥20% cold time đến ready-to-interact; warm không chậm >10% | 5+ samples per condition |
| Memory desktop | Aim giảm ≥20% median idle/playing full process tree; không material regression >10% core scenarios | Working set/private bytes cùng metric, p95/median |
| Installer size | Aim giảm ≥30% installer, report downloaded/installed size gồm WebView2/cache/sidecar separately; no artificial strip codecs | SHA/file size actual |
| CPU/GPU & animation | No material regression >10% ở core comparison; frame/long task measurements cho 3 mode, no unintentional dropped audio; stop animation offscreen | FPS/frame time, CPU+GPU + audio error logs |
| Android pin/RAM | Không material regression >10% cùng script/duration; lock/background no wake storm | Android samples + thermal/brightness/network |
| Stability/data/security | 0 Sev0/1 open, 0 crash/ANR in planned soak, 0 lost playlist/queue in approved cases, 0 wrong/unauthorized source selection | Soak & failure-injection/DB diff |
| UX | Tác vụ thực (resume, search→play, connect token, save moment, mode switch, settings) completion rate & thao tác/time. Mục tiêu resume 1 tap và paired reconnect không setup lại, mode swipe 1 gesture + accessibility alternative | Before/after task logs/user notes |

Gate P06 đề xuất: all MUST functional/quality PASS; không hồi quy trọng yếu >10% khi comparable; tối thiểu 2 cải thiện đo được trên các metric kỹ thuật (mục tiêu ít nhất RAM hoặc latency), 1 cải thiện task UX có evidence; phải giải thích raw data/noise. Nếu mục tiêu không đạt, profile và fix hoặc đề xuất owner scope trade-off rõ ràng; không gọi "nhanh hơn" từ framework choice. Chưa đo thực => NOT_RUN, không bù bằng test tự động.

## 7. Cổng phát hành và lịch đề xuất

- Các run không đồng nghĩa release. M00→M01→M02→M03/M04 song song→M05→M06→M07→M08→M09→M10. U02 concept và UI prototype chạy sớm; M05 contract work bắt đầu trước integration. Không lấy mốc ngày tùy tiện: ước lượng riêng sau M02, dựa số commands/legacy coverage/POC/hardware. Báo actual elapsed, work remaining và critical blockers mỗi run.
- Owner touchpoints: concept + chênh lệch scope ở M02; hỗ trợ Honor/DAC/keys khi cần; cuối M10 combined UAT. Anti chạy emulator, ADB physical khi có quyền và thiết bị, có thể gom lần kiểm thử owner thực; không gọi PASS nếu hardware chưa có. 24h test khởi động trước để giảm chờ nhưng phải trên RC được nghiệm thu hoặc thực hiện lại.
- Candidate gate: M09 frozen manifest with exact source ref, clean build commands, installer/portable/APK hash, profiles; no missing package asset. Candidate path proposed release/not-2.0-rc.N with distinct dirs. M10 uses exact same files; no overwrite. Final stable metadata/signing changes => rerun affected package/update/signature smoke. Never publish public before authorization.
- Required traceability: each old F01–F13, L01–L15, UI01–UI12, A01–A07, C01–C10, M01–M06 and STG0 IDs mapped to UAT case(s)/contract + platform. This checklist is minimum; protect additional behavior found in actual latest code/docs. Any mandatory omission = gap not PASS. If scope changes, record decision ID, old/new behavior, user reason, new tests, rollback. No automatic feature removal.
- Release GO is only valid if mandatory checklist 100% PASS, all exceptions explicitly scoped and approved; 0 unresolved Sev0/Sev1, no required SKIP/NOT_RUN/BLOCKED, bench gate met, migration/rollback and verified package/signing/rights satisfy release audience. Optional experiment can be disabled and documented. Internal unsigned Stable/pilot must be labeled limited audience, public claims and distribution blocked where rights/signing incomplete.
- This plan does not authorize code change today. It is a detailed implementation and verification proposal for Anti/Codex. Local worktree, current actual toolchains, POC, test counts, schedule, UX validation and hardware still need execute/measure; all proposed thresholds review M00.

## 8. Stage 0 issue mapping (không bỏ sót)
| STG0 | Phiên chịu trách nhiệm | Evidence/gate |
|---|---|---|
| 01 clean Host, no IPX | M00/M01/M06 | refs + screenshots + R01/U gates |
| 02 Android checkpoint | M00/M05 | tag/ABI + provenance D01–D05/R04 |
| 03 queue URL | M01/M05 | N09/N11/A04 |
| 04 DHCP & reconnect | M01/M05 | N04–N08/N12 |
| 05 playlist FK/identity/backup | M01/M04/M07 | L03,L06–L09,X04–X08 |
| 06 waveform WIP | M01/M03/M05 | A10,U07,N09 |
| 07 disconnect/revoke | M01/M05 | N02,N06–N08 |
| 08 Android lifecycle | M01/M05 | D01–D05 |
| 09 licenses/assets | M01/M09 | S02/R05 |
| 10 remote fallback/WAN deferred | M01/M05/M09 | N06,S04 |
| 11 old token reconnect | M01/M05/M10 | N04,N05,N07,N12 |
| 12 mini waveform FAIL | M01/M06 | A10,U07 |
| 13 shuffle/QR/landscape | M01/M05/M06 | A05,N02/U08 |
| 14 scope gates | M01/M07/M09 | S04/X08 |
| 15 schema isolation | M00/M04/M09 | L06–L09,R03/R10 |
| 16 real Honor/DAC | M05/M08/M10 | A06/A07,D01–D05,N12/P04 |

Appendix đi kèm: NOT_2_0_UAT_CHECKLIST.md gồm 76 test records có thao tác/mong đợi, trạng thái, evidence field và release gate. M00 bổ sung ID nếu phát hiện chức năng protected chưa map, không xóa coverage.

---

## 9. Revision 1.1 Addendum — Product Owner Post-G02 Ruling & Design Heritage Lock (`M03-D00` · 2026-12-27)

1. **Technical Architecture (`G02` Track A):** **APPROVED.** Proceed with **M03** (Tauri 2 Desktop Shell + Direct Pure-Rust Audio Engine `not-audio` / `not-core` / `not-windows-audio`, zero Electron/Node/N-API runtime) in `ANTIGRAVITY_ONLY` mode on branch `feature/not-2.0-m03-native-runtime`.
2. **Design Direction Adjustment:** **`NỐT DESIGN EVOLUTION — Kế thừa bản sắc, cải tổ trải nghiệm.`**
   - **Concept A / B / C (`qa/design/not-2.0-m02-concepts/`):** `RESEARCH_REFERENCES_ONLY` (historical research preserved untouched; never copied wholesale into production).
   - **Full Concept Replacement:** `REJECTED`.
   - **Design Evolution Approach:** `APPROVED`.
   - **Protected Design Components:** `LOCKED` under [`NOT_2_0_DESIGN_HERITAGE_LOCK.md`](./NOT_2_0_DESIGN_HERITAGE_LOCK.md) and [`NOT_2_0_DESIGN_DECISION_LEDGER.md`](./NOT_2_0_DESIGN_DECISION_LEDGER.md) (Focus Vinyl curved-arc lyrics + 260-bar spectrum + oversized left-cropped platter + Windows tonearm; Orbital 360° ring + left-shift lyrics; Editorial 7-Card Gallery + Giant Typography; `nốt.` / `n.`; Adaptive Glass/Themes; `HybridWaveformSeekBar`; Floating MiniPlayer / `NỐT Mini` / Android Live Waveform; Quick EQ A/B).
   - **Information Architecture Proposals (`IA-DEC-01..03`):** `NOT_AUTO_APPROVED` (`PENDING_OWNER_REVIEW`).
   - **M06 Production Design:** Must execute strictly under `NOT_2_0_DESIGN_HERITAGE_LOCK.md` and approved UX defect fixes, separating Windows accepted heritage from known Android P0 defects.



---

## 10. Revision 1.2 Addendum — Gate G04 Verdict (`M04` · 2026-12-27)

- **Gate G04 Verdict:** **`M04_TECHNICAL_PASS_PHYSICAL_PENDING`** on branch `feature/not-2.0-m04-storage-library`.
- **Delivered:** Pure-Rust `not-storage` crate (`rusqlite 0.32`, `lofty 0.22`, `unicode-normalization`), real 882-track M00 migration + fault-injection verification, stable Track/Source Identity (`ADR-009`), incremental scanner, single `QueueAuthority -> PlaybackEngine` pipeline, shared renderer integration (`10/10` real-data WebView2 screenshots PASS), `exit 91` production DB guard, and packaged NSIS reference (`qa/packaged/not-2.0-m04-library-reference/`, `6.18 MiB`).
- **Scope Boundary:** M05 Host–Client migration, M06 Design Evolution, M07 Moments, and Stable release remain locked until Product Owner authorization after Gate G04.


---

## 11. Revision 1.3 Addendum — M04-R20 Stable UI Parity & Product Evolution Principle (`2026-12-27`)

- **Governing Principle:** **`PRESERVE WHAT WORKS — IMPROVE WHAT DOESN'T — ADD WHAT MATTERS.`**
- **Architecture Rule:** Tauri 2 (`tauri-m04`) mounts `src/renderer/src/app/App.tsx` (Windows Stable v1.2.0 `daf0901`) directly via `LosslessDesktopApi` (`tauri-lossless-api.ts`) backed by pure-Rust `not-storage` and `not-windows-audio`. Synthetic QA shells are prohibited.
- **Product Evolution Register:** [`NOT_2_0_PRODUCT_EVOLUTION_REGISTER.md`](./NOT_2_0_PRODUCT_EVOLUTION_REGISTER.md) governs all `KEEP / IMPROVE / FIX / BUILD / VALIDATE / DEFER / REJECT / CONSOLIDATE` decisions across M05–M10.
- **Current Gate:** **`M04_R20_TECHNICAL_PASS_OWNER_VISUAL_UAT_PENDING`** on branch `fix/not-2.0-m04-r20-stable-ui-parity`.


## 12. Revision 1.4 Addendum — M05 Rust Host–Client & Android Integration (`2026-12-27`)

- **Current Gate:** **`M05_TECHNICAL_PASS_PHYSICAL_PENDING`** on branch `feature/not-2.0-m05-rust-host-client`.
- **Delivered:** Pure-Rust `native/crates/not-connect` (`axum 0.8`, `tokio-rustls`, `rcgen`, `mdns-sd`, `StorageCatalogProvider` over `not-storage`, `not-audio` waveform, chunked `200`/`206`/`416` streaming, fail-closed `403` revoke), Tauri `m05.rs` + `tauri-connect-bridge.ts`, `M04-R20-ALAC-AUTOPLAY` fix (`bootstrap-tauri-api.ts`), and packaged `qa/packaged/not-2.0-m05-ecosystem-reference/`.
- **Physical Pending:** Honor X9e Pro physical LAN mDNS, streaming, Wi-Fi/4G switch, and 24-hour real-time elapsed reconnect (`NOT_2_0_M05_PHYSICAL_UAT_CHECKLIST.md`).
