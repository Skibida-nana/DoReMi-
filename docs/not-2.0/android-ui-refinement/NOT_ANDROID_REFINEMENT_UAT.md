# NỐT Android — Refinement UAT & Honor X9e Pro Checklist

- **Target Build:** `1.0.0-rc.14-hotfix.2-debug` (`versionCode: 10116`, commit `1c2b6ef`)
- **Packaged APK:** [`qa/packaged/not-2.0-android-ui-refinement/not-android-ui-refinement-debug.apk`](../../../qa/packaged/not-2.0-android-ui-refinement/not-android-ui-refinement-debug.apk)
- **Emulator Environment:** `NOT_Phone_QA` (Android 15 API 35, `1080×2400 @ 420dpi`) — **Automated & CDP Verified**
- **Physical Device:** **Honor X9e Pro** — **`NOT RUN / OWNER UAT REQUIRED`** (`adb devices -l` returned 0 connected physical devices).

---

## 1. Issue-Level UAT Status

| Issue ID | Description | Emulator (`NOT_Phone_QA`) | Physical (`Honor X9e Pro`) |
| :--- | :--- | :--- | :--- |
| `AND-UI-01` | Now Playing Portrait empty space eliminated (`20–21dp` Art→Title gap) | **PASS** | `NOT RUN / OWNER UAT REQUIRED` |
| `AND-UI-02` | High-density mirrored static waveform (`56dp`, real peaks, neutral placeholder) | **PASS** *(constant-amp synthetic FLAC in emu; normalized peaks verified in TS unit test)* | `NOT RUN / OWNER UAT REQUIRED` *(verify on real dynamic music)* |
| `AND-UI-03` | Interactive artwork horizontal parallax on waveform drag + seek-on-release | **PASS** (`matrix(1.07,0,0,1.07,-10.1,0)` during drag, reset on cancel) | `NOT RUN / OWNER UAT REQUIRED` |
| `AND-UI-04` | Focus Vinyl 360° outer-rim audio ring centered on disc, zero overlap | **PASS (Dark & Landscape)** / **PARTIAL (Light script-override)** | `NOT RUN / OWNER UAT REQUIRED` *(verify Light mode via Settings toggle)* |
| `AND-UI-05` | Scroll-to-Top visible at `>= 1.05× vh`, viewport-anchored above MiniPlayer | **PASS** (`btnTop=650`, `inViewport=true` at `scrollTop=1060`) | `NOT RUN / OWNER UAT REQUIRED` |
| `AND-PERF-01` | Multi-tier RAM/Disk artwork cache, dedup, WebView cache (`-21.65%` PSS) | **PASS** (`40/40` warm `10ms`, `0` errors) | `NOT RUN / OWNER UAT REQUIRED` |
| `AND-UI-06` | Refined MiniPlayer (`44/48/44dp` targets, `42dp` art, Landscape 3-col grid) | **PASS** | `NOT RUN / OWNER UAT REQUIRED` |

---

## 2. Mandatory 28-Scenario Verification Matrix

| Scenario | Emulator Status | Evidence / Notes | Honor X9e Pro |
| :--- | :--- | :--- | :--- |
| Now Playing Portrait (Dark & Light) | **PASS** | `01`, `02` (`20dp` gap at `400×871`) | `OWNER UAT REQUIRED` |
| Focus Vinyl Portrait (Dark & Light) | **PARTIAL** | `04` PASS; `05` layout PASS, script `dataset.theme` caused dark-on-dark | `OWNER UAT REQUIRED` |
| Orbital Portrait | **PASS** | `07` + P1 seek-on-release fix (`99a8f5f`) | `OWNER UAT REQUIRED` |
| All 3 Landscape Modes | **PASS** | `03`, `06`, `08` (`915×412dp`) | `OWNER UAT REQUIRED` |
| Light / Dark / Dynamic Theme Transitions | **PARTIAL** | Tested via DOM override in emu; test real Settings toggle on phone | `OWNER UAT REQUIRED` |
| Long Track Title / Long Artist Name | **PASS** | Truncation & single-line ellipsis preserved (`01..12`) | `OWNER UAT REQUIRED` |
| Missing Artwork / Artwork Loading | **PASS** | Neutral fallback + `192px` thumbnail decode | `OWNER UAT REQUIRED` |
| Fast Library Scrolling / Scroll Back | **PASS** | `gfxinfo p95: 150ms→101ms`, warm `10ms` | `OWNER UAT REQUIRED` |
| Scroll to Top (All compatible lists) | **PASS** | Shared `LibraryBackToTopButton` across lists + `ResizeObserver` | `OWNER UAT REQUIRED` |
| MiniPlayer Prev / Play-Pause / Next | **PASS** | `44/48/44dp` targets verified in `after-metrics.json` | `OWNER UAT REQUIRED` |
| Waveform Seek / Drag & Cancel | **PASS** | `interactiveSeekAudit` confirmed transform + cancel reset | `OWNER UAT REQUIRED` |
| Remote Waveform Seek & LAN Host Playback | **PASS** | `40/40` Host artwork + `hostReconnect: PASS` | `OWNER UAT REQUIRED` |
| Rapid Track Switching | **PASS** | Stale waveform/artwork guards (`99a8f5f`, `6eae74f`) | `OWNER UAT REQUIRED` |
| Screen Rotation | **PASS** | Portrait ↔ Landscape `915×412dp` verified | `OWNER UAT REQUIRED` |
| Lock / Unlock & App Background / Foreground | **PASS** | `lockUnlock: PASS` (`status: true`) | `OWNER UAT REQUIRED` |
| Local Playback / Reconnect / App & Host Restart | **PASS** | Local FLAC + LAN Host reconnect verified | `OWNER UAT REQUIRED` |

---

## 3. Honor X9e Pro Physical UAT Checklist (For Product Owner)

1. **Cài đặt APK:** Gỡ bản cũ (hoặc cài đè `-r -d`) từ [`not-android-ui-refinement-debug.apk`](../../../qa/packaged/not-2.0-android-ui-refinement/not-android-ui-refinement-debug.apk).
2. **Now Playing Portrait (`AND-UI-01`):** Mở một bài hát bất kỳ → xác nhận artwork và tiêu đề bài hát cân đối (~20dp), không còn khoảng trống lớn ở giữa màn hình.
3. **Static Mirrored Waveform (`AND-UI-02`):** Phát một bài nhạc thật có đoạn nhỏ/lớn → xác nhận waveform 2 tầng mảnh, có độ tương phản biên độ rõ ràng (không phẳng), phần đã phát dùng màu accent của NỐT.
4. **Interactive Artwork Seeking (`AND-UI-03`):** Nhấn giữ và kéo ngón tay trên thanh waveform → xác nhận artwork dịch chuyển mượt theo phương ngang, thời gian preview cập nhật ngay, **không bị giật tiếng**, thả tay mới tua; kéo rồi hủy (`pointercancel`) thì khôi phục vị trí cũ.
5. **Focus Vinyl 360° Audio Ring (`AND-UI-04`):** Chuyển sang Focus Vinyl (Portrait & Landscape, Dark & **Light Mode qua Cài đặt**) → xác nhận dải sóng âm ôm trọn chu vi đĩa nhìn thấy, không đè lên thanh tiến trình hay chữ, và chữ trong Light Mode đọc rõ ràng.
6. **Scroll-to-Top (`AND-UI-05`):** Cuộn xuống ~1.5 màn hình ở Songs/Albums/Artists/Favorites → nút quay về đầu trang xuất hiện ngay phía trên MiniPlayer, bấm vào cuộn mượt về đầu và tự ẩn.
7. **Artwork Scroll Performance (`AND-PERF-01`):** Cuộn nhanh thư viện Local & thư viện Windows Host qua LAN → artwork hiện nhanh, không nhầm ảnh bài khác, cuộn ngược lại tức thời.
8. **MiniPlayer (`AND-UI-06`):** Kiểm tra MiniPlayer ở Portrait & Landscape → nút Prev/Play/Next dễ bấm, chữ dài không tràn, waveform thu gọn sạch sẽ.

---

## 4. Integrated Windows + Android Physical UAT Checklist (Section 25)

1. **Windows Standalone / Installer:** Chạy [`NOT-2.0-Win-Android-Refinement-x64-setup.exe`](../../../qa/packaged/not-2.0-win-android-refinement/windows/NOT-2.0-Win-Android-Refinement-x64-setup.exe) (hoặc bản Portable [`Launch-NOT-Portable.cmd`](../../../qa/packaged/not-2.0-win-android-refinement/windows/unpacked/Launch-NOT-Portable.cmd)) → xác nhận giao diện Windows không bị biến dạng, phát nhạc local mượt.
2. **Android APK (`a7fa244`):** Cài [`not-android-ui-refinement-debug.apk`](../../../qa/packaged/not-2.0-win-android-refinement/android/not-android-ui-refinement-debug.apk) lên **Honor X9e Pro**.
3. **Kết nối Wi-Fi LAN thật (Honor X9e Pro ↔ Windows Host mới):** Quét QR ghép nối → cuộn thư viện Host (kiểm tra tốc độ tải thumbnail & không lặp request), phát bài nhạc thật → kiểm tra waveform 360-bin từ Host, tua xa (`seek`), `Host Shuffle`, `Autoplay`, ngắt/nối lại và khởi động lại Windows Host.
4. **Tương thích ngược Windows Stable `v1.2.0`:** Kết nối Honor X9e Pro tới bản Windows Stable `v1.2.0` hiện tại → xác nhận danh sách nhạc, artwork và phát nhạc hoạt động bình thường (waveform fallback mượt nếu endpoint không có trên `v1.2.0`).
5. **Độc lập phát nhạc:** Khi Honor X9e Pro đang phát/seek/shuffle từ Host, kiểm tra trình phát trên Windows vẫn hoạt động độc lập, không bị đổi bài theo Client.
