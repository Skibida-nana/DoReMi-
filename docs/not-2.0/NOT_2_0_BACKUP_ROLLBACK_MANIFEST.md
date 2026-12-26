# NỐT 2.0 — BACKUP & ROLLBACK MANIFEST (M00)

## 1. Windows Stable `v1.2.0` Artifacts (Protected & Verified)

- **Thư mục:** `G:\Source code DoReMi\release\v1.2.0\` (`release/windows-v1.2.0` @ `daf0901`, tag `v1.2.0`, `UNSIGNED_BUILD`).
- **SHA-256 đã xác minh:**
  - `NOT-1.2.0-x64-setup.exe` (`135,937,305 B`): `a5815cc8671e7c4c92a713240de5ae54b78142c175e5069588239844a2492b10`
  - `NOT-1.2.0-x64-portable.exe` (`123,255,376 B`): `18fdfd5a88b47291b9e9cb8eb4cfc1bac776da8a55e8009079ba60638af6cf1a`
  - `NOT-1.2.0-x64-portable.zip` (`171,581,285 B`): `edf028e6627c6947def443db43fa083a1e1679dca9bd4915af49b9f7eaaec5e3`
  - `win-unpacked/NOT.exe` (`249,978,368 B`): `e32ce88968c3c83ef9b1b4173a8b9ceaf1543d9a8a4679d79b13397f450b552e`
  - `win-unpacked/resources/app.asar` (`25,242,293 B`): `4e9792f802806487c646202a896663eb1b1b532990133feb3c6e5fb18ec03f3a`
  - `win-unpacked/resources/nrc04/addon.node` (`1,368,576 B`): `19457c867fcd2c2de1d0763f6c81afa93cf6ef61d11247454e9a336a548bc83d`
  - Tổng dung lượng `win-unpacked/`: `428,760,970 B` (`408.90 MiB`).

## 2. Production Profile (`%APPDATA%\Lossless Player`) & Consistent M00 Backup

- **Live `library.db`:** `5,304,320 B`, SHA-256 `80f939b38d0e8db777cd4b18191b20687726c6a897e5f0321ccfbe6fa0f1bc91` (không thay đổi trước/sau M00).
- **Backup Stage 0:** `backups/stage0-stable-v1.2.0-backup-20261226/` (giữ nguyên).
- **Backup nhất quán M00 (SQLite Online Backup API `better-sqlite3` `db.backup()`):**
  - Đường dẫn: `G:\Source code DoReMi\backups\m00-consistent-backup-20261226\`
  - `library.db` SHA-256: `93eec309b4d6738273e7c71ab8d9c04d48af92ac00d79b3a493aca74919bb7e9`
  - Kèm cấu hình không nhạy cảm: `session-restore.v1.json`, `session-restore.v1.prev.json`, `update-settings.json`, `update-announcements.json`, `cloud-download-prefs.json`.

## 3. Kết quả kiểm thử Restore trên bản sao độc lập

- **Bản sao kiểm thử:** `G:\Source code DoReMi\backups\m00-restore-verification-clone-20261226\library.db`
- **Kết quả (`ELECTRON_RUN_AS_NODE=1` + `better-sqlite3`):**
  - `PRAGMA integrity_check`: `["ok"]`
  - `PRAGMA foreign_key_check`: `0` vi phạm
  - `schema_migrations`: `13` (SQLite schema v13 trên bản Stable v1.2.0)
  - `tracks`: `882` (`130` distinct albums, `107` distinct artists)
  - `playlists`: `5`, `playlist_tracks`: `93` (`0` lỗi thứ tự cột `position`)
  - `favorites`: `3`
  - `listening_sessions`: `1,129`, `listening_events`: `1,132`, `listening_daily_buckets`: `1,189`, `listening_event_daily_buckets`: `1,192`
  - `track_artwork`: `882`, `track_lyrics`: `882`, `track_metadata_overrides`: `0`
  - `connect_authorized_devices`: `3`, `connect_host_config`: `1`, `connect_shared_sources`: `1`
  - `library_roots`: `2`, `library_exclusions`: `37`, `user_profile`: `1`, `app_preferences`: `2` (`personalization`, `phase3_collections_migrated`).

## 4. Android Checkpoint & Rollback

- **Android Workspace (`G:\NOT-Android-Phone`):** `feat/android-phone-v1.0.0` @ `9e097bd9f90cf2fab7aa6bc3be3713755dd24316`, tag `checkpoint/android-rc14-hotfix2-wave1`, snapshot `backups/wave1-android-rc14-hotfix2-snapshot-20261226/`.
- **Reference APK:** `release/android-phone/rc14-hotfix-02/NOT-Android-Phone-1.0.0-rc.14-hotfix.2.apk` (`10,130,716 B`, SHA-256 `d20e3be2f53961727906f8e605225b9d571ec0ab20f6b04ca7b984b70852c400`).
- **Quy trình Rollback Windows:** Đóng mọi tiến trình `NOT*`, giữ/cài lại `release/v1.2.0/NOT-1.2.0-x64-setup.exe`, khôi phục `%APPDATA%\Lossless Player` từ `backups/m00-consistent-backup-20261226/` (không dùng DB schema v14+ cho v1.2.0).
