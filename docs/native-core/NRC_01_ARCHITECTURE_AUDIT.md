# NRC-01 · Kiến trúc Windows Stable

Baseline đã đối chiếu tại [Resource baseline](NRC_01_RESOURCE_BASELINE.md). Sơ đồ mô tả ownership từ source của `ef3d4b3`.

```mermaid
flowchart LR
    UI[React Renderer và player stores] -->|typed invoke / events| P[Sandboxed preload]
    P --> M[Electron Main]
    M --> DB[(SQLite v10 WAL)]
    M --> D[Disk, metadata và artwork]
    UI -->|lossless-media Range| M
    M -->|TLS Range, revision| H[Host LAN hoặc Remote HTTPS]
    M -->|source bytes hoặc ALAC PCM WAV| UI
    UI --> A[Chromium Web Audio]
    A --> W[Windows audio endpoint]
```

| Tầng | Ownership và luồng | Chi phí cần đo | Điểm tích hợp |
|---|---|---|---|
| Presentation | React/TS dùng external store qua `useSyncExternalStore`. Player store có subscription chọn lát state. Sidebar, Mini, Now Playing, Gallery, Focus Vinyl và Lyrics subscribe state từng bề mặt. App áp theme/background, CSS composite blur và ảnh. Visibility policy theo document/window, Mini giao tiếp bằng snapshot. [Player store](../../src/renderer/src/stores/player-store.ts) · [App](../../src/renderer/src/app/App.tsx) · [Animation](../../src/renderer/src/utils/animation-policy.ts) · [Gallery](../../src/renderer/src/components/EditorialPlaylistGallery.tsx) · [Vinyl](../../src/renderer/src/components/VinylTurntable.tsx) | JS render/geometry, frame time, texture/artwork và compositor memory. Tần suất theo Profiler/trace. | Đo Renderer/Chromium trước. |
| Application | Queue/controller giữ intent, Manual Queue và Play Next LIFO, AudioEngine quản lý transition và vị trí. Session restore phục hồi paused. Library/Search dùng source cụ thể, Connect quản lý transport riêng. Playlist/preferences/statistics lưu qua Main. [Queue](../../src/renderer/src/player/playback-queue.ts) · [Restore coordinator](../../src/renderer/src/player/session-restore-coordinator.ts) · [UI store](../../src/renderer/src/stores/ui-store.ts) · [Library](../../src/renderer/src/stores/library-store.ts) · [Statistics](../../src/main/services/statistics-service.ts) | Snapshot, materialization, lọc, lookup, events. | Giữ contract TypeScript. |
| Electron | Main khởi tạo DB/protocol/service, BrowserWindow có sandbox và context isolation, preload expose API theo allowlist, Main validate input qua IPC. Main điều phối suspend/resume/quit. Có process Chromium và subprocess cho công cụ codec/Tailscale. Source Main hiện dùng module/service trực tiếp cho playback và DB. [Main](../../src/main/index.ts) · [Window](../../src/main/windows/main-window.ts) · [Preload](../../src/preload/index.ts) · [IPC](../../src/main/ipc/register-ipc.ts) · [Validators](../../src/main/ipc/validators.ts) · [Codec process](../../src/main/services/codec/process-execution.ts) | IPC structured clone, Main event loop, process residency. | PoC utility process cho addon khi được duyệt. |
| Data | Main sở hữu better-sqlite3, WAL và migration v10. Scanner duyệt thư mục có canonical visited set, nhường event loop mỗi thư mục. Library gọi metadata/artwork và transaction. Audio metadata đọc bằng music-metadata cùng probe M4A; lyrics/artwork/override có repository. Connect gộp activity writes. [DB](../../src/main/database/connection.ts) · [Migration](../../src/main/database/migrations.ts) · [Scanner](../../src/main/services/scanner-service.ts) · [Library service](../../src/main/services/library-service.ts) · [Metadata](../../src/main/services/metadata-service.ts) · [Artwork](../../src/main/services/artwork-service.ts) · [Lyrics](../../src/main/database/lyrics-repository.ts) | Directory/file/SQL I/O, parse CPU, artwork allocation, snapshot/GC. | PoC parser hoặc worker nếu profile phân bổ được chi phí. |
| Audio | Main serve local Range và decoder ALAC WASM, Renderer sở hữu HTMLAudioElement và graph Web Audio, OS sở hữu endpoint output. Analyzer thuộc codec/tooling hoặc analyser realtime trong DSP. [Pipeline audit](NRC_01_AUDIO_PIPELINE_AUDIT.md) | Decode, PCM copies, DSP và OS scheduling. | ALAC decode và Windows output theo gate riêng. |
| Network | Host local disk → authenticated HTTP Range. LAN pin SPKI, Remote gateway loopback với public HTTPS provider, remote trust token riêng. Client điều phối handover, bounded cache và scoped agents; Host quản lý power và admission. [Host](../../src/main/services/connect/host-service.ts) · [Client](../../src/main/services/connect/connect-client.ts) · [Streaming](../../src/main/services/connect/audio-streaming-service.ts) · [Remote gateway](../../src/main/services/connect/remote-gateway-service.ts) · [Funnel](../../src/main/services/connect/tailscale-funnel-provider.ts) · [Smart connection](../../src/main/services/connect/smart-connection-manager.ts) · [Host power](../../src/main/services/connect/host-power-manager.ts) | TLS/Range, socket lifecycle, cache copy, disk/connect RTT. | Giữ trust và protocol tại Main. |

### Hợp đồng bảo vệ

- Gallery 7 thẻ, `YOUR MUSIC YOUR WORLD`, Vinyl/tonearm/radial lyrics, Mini và theme/Glass/personalization kế thừa baseline đã duyệt. Đối chiếu [Protected UI registry](../phase-7/DOREMI_PROTECTED_UI_REGISTRY.md) và [manifest nghiệm thu lịch sử](../phase-7/NOT_FINAL_TECHNICAL_AUDIT.md).
- Queue, Previous 3 giây, Auto Continue, pause/seek/sleep timer và restore paused thuộc hợp đồng ứng dụng. Backup/restore, metadata override, appId/userData và schema v10 giữ khả năng mở bản Stable. [Queue](../../src/renderer/src/player/playback-queue.ts) · [Engine](../../src/renderer/src/player/audio-engine.ts) · [Restore service](../../src/main/services/session-restore-service.ts) · [Backup integrity](../../src/main/database/integrity.ts)
- Connect giữ secure pairing, SPKI, nguồn/revision và ưu tiên foreground. Conditional Next-Track Warmup thăm dò tối đa 512 KiB audio qua các range tối đa 256 KiB, có budget metadata riêng và hủy theo intent. Adaptive Forward Buffer/read-ahead vẫn tắt theo disposition FIX4. [Connect Client](../../src/main/services/connect/connect-client.ts) · [Bằng chứng và disposition](../../.ai-context/DECISIONS.md) · [Host budget](../../src/main/services/connect/resource-budget.ts)
- Dữ liệu xác minh, phạm vi Git và trạng thái nghiệm thu xem [final report](NRC_01_FINAL_REPORT.md).
