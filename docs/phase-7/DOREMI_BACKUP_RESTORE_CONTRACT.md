# D11 · Backup, Restore và Backup Safety

> **W11-B0 trên fixture.** `ProfileBackupFixture` dùng SQLite Online Backup, manifest v1, SHA-256, integrity và FK. Bao gồm track/playlist art, profile avatar/background/font theo refs. Loại Connect identity, credential và quyền chia sẻ khỏi bundle. Restore stage cùng volume, quarantine và rollback bằng rename. Đã thử lỗi giả lập ENOSPC và dừng tiến trình sau stage/quarantine/install. UI, export Chromium và kiểm mất điện vật lý thuộc phạm vi phát hành. [Nguồn](../../src/main/database/backup-safety.ts) [Test](../../tests/phase73-backup-safety.test.ts)

**P0 Windows Stable và điều kiện trước migration/thay đổi có rủi ro dữ liệu.** Đây là thiết kế đề xuất, chưa có luồng sản phẩm. [Release](DOREMI_RELEASE_READINESS_MATRIX.md)

## Phạm vi dữ liệu thực

| Nơi lưu hiện tại | Đưa vào thiết kế |
|---|---|
| `library.db` dưới legacy userData | Snapshot nhất quán tracks/roots, playlists/entries, favorites, overrides, custom lyrics, profile refs, settings/EQ và listening history. SQLite cũng có Connect config/authorized-devices/remembered-hosts; dùng bản staging đã lọc thông tin liên quan đến quyền/identity theo schema, giữ integrity và không kích hoạt lại share/Host. [Schema](../../src/main/database/migrations.ts) |
| `artwork-custom`, `profile-media` gồm avatar/background/fonts | Bản gốc do người dùng đưa vào, giữ refs và checksum. Giữ file còn được tham chiếu; cover từ file gốc, thumbs, embedded artwork cache có thể dựng lại. [ArtworkService](../../src/main/services/artwork-service.ts) [ProfileService](../../src/main/services/profile-service.ts) |
| Renderer localStorage/sessionStorage | Một số fallback/mirror và presentation. Chỉ export key allowlist có dữ liệu thực cần bảo toàn sau đối chiếu desktop/legacy; không copy nguyên Chromium profile hoặc ghi đè DB đang có bằng mirror cũ. [UiStore](../../src/renderer/src/stores/ui-store.ts) |
| `connect/secrets.json` và Host key material | Loại khỏi archive. DPAPI gắn với ngữ cảnh Windows, không giả định giải mã được khi đổi máy/profile. Restore mặc định Connect tắt và yêu cầu ghép/cấp quyền lại khi cần. Không dựa vào raw credential hoặc tự tái mở public access. [Secret storage](../../src/main/services/connect/secret-storage.ts) |
| Nhạc gốc, LRC bên cạnh nhạc, streaming cache và diagnostic logs | Bỏ mặc định. Custom lyrics trong database được giữ. Trình bày rõ mất đường dẫn nhạc thì relink theo ID, không sao chép/xóa file nguồn. |

## Quy trình đề xuất

1. Main chạy một operation trên userData legacy và destination được chọn. Kiểm dung lượng/permissions, khóa thao tác dữ liệu và đồng bộ DB↔assets tại một consistency point. Dùng `createDatabaseSnapshotBackup` (SQLite Online Backup), sau đó chuẩn hóa bản staging. Không copy live DB/WAL theo từng file. Khi assets thay trong lúc thu thập, retry có giới hạn hoặc dừng và báo.
2. Manifest versioned giữ format version, app version, schema version, giờ, loại file, đường tương đối, byte count, SHA-256 và exclusions. Bounded số file/kích thước giải nén, từ chối traversal, reparse/link, tên trùng theo Windows và metadata bất hợp lệ. Chỉ publish sau khi hash và integrity pass, giữ nguyên backup trước.
3. Restore coi archive là input chưa tin cậy. Stage cùng volume trong thư mục do app sở hữu, verify hash, schema tương thích, `integrity_check`/FK và các refs thiết yếu. Hash trong manifest kiểm hỏng dữ liệu, không xác thực nhà phát hành. Với schema mới hơn khả năng app hoặc package hỏng, từ chối an toàn. Xem trước phạm vi và xác nhận thao tác; không merge tự động.
4. Dừng scanner/jobs, chốt writers, đóng DB thật và xử lý WAL/SHM trước thay đổi. Lập recovery point cho DB, assets và preference liên quan. `restoreDatabaseBackupSafely` là primitive DB-only; dùng journal đổi DB và assets để crash giữa chừng có thể rollback cả tập, rồi kiểm lại trước commit. Giữ bản gốc và thông báo bước thất bại/dữ liệu phục hồi.
5. **Backup Safety tối thiểu:** snapshot kiểm được và thử restore, quarantine rollback point, reopen DB sạch, đối chiếu track/playlist/favorite IDs và metadata/media refs trên profile fixture, fault injection từng bước, disk full và power interruption/restart. Chặn migration có rủi ro nếu check thất bại; giữ trạng thái pre-change. Kế hoạch schema sau này phải có hỗ trợ đọc v10 hoặc chuyển phiên bản có rollback qua bản backup, chốt riêng trước khi đổi. Không restore vào profile thật trong W03. [DB helpers](../../src/main/database/integrity.ts) [AC12](DOREMI_UX_ACCEPTANCE_CHECKLIST.md)

Chủ dự án cần review retention, cấu trúc archive, cách xử lý những preference legacy chỉ còn trong Chromium, mức bao phủ snapshot và policy re-pair. Mọi phương án vẫn giữ appId/userData và không xuất token.
