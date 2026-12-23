# NỐT — UXR FINAL HOST/CLIENT PHYSICAL UAT

**Artifact Path:** `release/v1.1.0-not-uxr-stable-candidate/` (`NOT-1.1.0-x64-setup.exe`, `NOT-1.1.0-x64-portable.exe`, `NOT-1.1.0-x64-portable.zip`)
**Status:** `UXR_FINAL_READY_FOR_PACKAGED_UAT`

## A — Unicode & Localization
- [ ] Vietnamese UI hiển thị đúng trên Host.
- [ ] Vietnamese UI hiển thị đúng trên Client (`Mở thư viện máy chủ`).
- [ ] Tên bài hát, Artist, Album, Search, Lyrics tiếng Việt hiển thị đúng.

## B — Local & LAN Playback
- [ ] Local FLAC Playback, LAN Playback, Seek, Next/Previous, Pause/Resume.
- [ ] Audio Device Switching, Pure Audio, Graphic EQ, Parametric EQ.

## C — Remote HTTPS Playback
- [ ] Remote FLAC 16/44.1, 24/96, 24/192 (nếu thiết bị hỗ trợ), ALAC, WAV.
- [ ] Không còn hiện tượng phát 1–3 giây rồi dừng.
- [ ] Phát liên tục trên mạng ổn định, đủ băng thông.
- [ ] Remote Seek, Next/Previous, Pause/Resume; không phát dữ liệu cũ sau seek.
- [ ] Network interruption recovery, Host offline handling, Host reconnect.
- [ ] Không tự động giảm chất lượng âm thanh.

## D — Unified Library
- [ ] Remote tracks, albums, artists xuất hiện trong Library chính.
- [ ] Search tìm kiếm trên mọi nguồn; Source Filter (`Tất cả nguồn` / `Máy tính này` / Host) hoạt động đúng.
- [ ] Cùng Host không bị nhân đôi thư viện khi đổi LAN ↔ Remote HTTPS.
- [ ] Không mất dữ liệu khi Host offline; reconnect cập nhật availability.

## E — Playback Management
- [ ] Mixed-source Queue, Mixed-source Playlist, Remote Favorites.
- [ ] Play Next LIFO, Previous 3-second behavior, Auto Continue, Shuffle, Repeat, Session Restore paused.

## F — User Journey & Protected UI
- [ ] Kết nối Server ít thao tác hơn; nút **"Nghe nhạc trong Thư viện"** hoạt động đúng.
- [ ] Mục **"Nâng cao"** thu gọn mặc định nhưng vẫn đầy đủ chức năng kỹ thuật.
- [ ] Home Discovery sử dụng Unified Library.
- [ ] Focus Vinyl, Radial Lyrics, Editorial Gallery 7 thẻ, `YOUR MUSIC YOUR WORLD`, Mini Player, Audio Lab, Spectrum Analyzer, Crystal/Frosted/Ambient/Solid, Custom Background, Accent Color, Font Personalization được bảo toàn.

## G — Branding & Data
- [ ] `NOT.exe` icon, Taskbar icon, Alt + Tab icon, Start Menu / Desktop Shortcut, Single-instance.
- [ ] Existing Library, Playlists, Favorites, Settings, Theme, EQ presets, Remote configuration preserved.
