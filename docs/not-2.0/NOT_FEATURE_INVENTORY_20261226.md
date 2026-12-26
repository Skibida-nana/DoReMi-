# NỐT — Sổ kiểm kê chức năng & trạng thái phát triển
**Mốc:** 26/12/2026, sau Wave 1, trước Đợt 2 (Consolidated Stabilization)
**Chế độ:** ANTIGRAVITY_ONLY · FEATURE_FREEZE_ACTIVE · WINDOWS_STABLE_PROTECTED

Mục đích: phân biệt chức năng đang có, phần còn dở cần hoàn thiện, chức năng đang lỗi, phần đóng băng và ý tưởng tương lai. Đây là sổ hiện trạng, không phải yêu cầu triển khai mới.

## 0. Cách đọc
- **CÓ**: có chức năng, đã ghi nhận hoạt động trong phạm vi tài liệu/UAT tương ứng. Không có nghĩa mọi thiết bị đều PASS.
- **HT**: đã có triển khai hoặc giao diện nhưng còn thiếu nghiệm thu hoặc độ hoàn thiện.
- **SỬA**: vấn đề xác định trong Stage 0/Wave 1 hoặc lỗi owner từng báo, cần tái hiện và sửa trong Đợt 2.
- **CXN**: chưa xác minh đầy đủ tồn tại, parity hoặc hành vi trên bản hiện tại; không được tự thêm để làm bằng Windows.
- **ĐB**: đóng băng đối với ứng viên chia sẻ đầu. Preserve code/dữ liệu, khóa an toàn ở các lớp liên quan; không xóa/tắt chức năng đang hoạt động trên bản Windows Stable.
- **ĐỂ SAU**: không thuộc phạm vi hiện tại. 
- Báo cáo Wave 1 và Stage 0 là lời báo cáo từ môi trường owner, không phải build/hardware test mới chạy trong lần lập sổ này. “SỬA” là backlog đã định, chưa có báo cáo xác nhận Anti đã bắt đầu/sửa xong Đợt 2.
- Nguồn: W = Windows User Guide v1.2.0 ở 1f62719; R = Protected Feature Contract; C = Cross-Platform Contract/Compatibility Matrix RC13; S0 = Stage 0 owner-supplied report; W1 = Wave 1 integrated report; U = owner UAT/feedback trước RC14; SRC = đọc source Windows stable ở 1f62719; P = kế hoạch v0.3. Chi tiết URL cuối file.

## 1. Phiên bản và nền tảng
| Nền tảng | Phiên bản/ref | Trạng thái |
|---|---|---|
| Windows Stable | v1.2.0, tag v1.2.0 / daf0901 | Product Owner UAT 39/39 theo hồ sơ; unsigned. Wave 1 xác nhận 8/8 artifact và DB production hash nguyên vẹn. |
| Windows Host v2 cũ | 1.3.0-hostv2.1 / d6fd3fb | Candidate cũ kế thừa IPX, không dùng làm nền production; giữ tham chiếu. |
| Windows Host v2 Clean | fix/windows-host-v2-clean-baseline / 990af83 theo báo cáo; gốc 1f62719 | Đã cherry-pick native analyzer + Host v2. Không đưa IPX renderer trở lại. Windows build, dev smoke, 46/46 targeted, Node/Electron mỗi suite 488 PASS/0 FAIL/14 SKIP. Chưa xác nhận packaged/physical clean candidate. |
| Android Phone | v1.0.0-rc.14-hotfix.2 / versionCode 10116; checkpoint 9e097bd | Debug build và Gradle unit PASS; TS suite 77 PASS/1 FAIL; Honor NOT_RUN/BLOCKED, chưa release signed candidate mới. |
| Android Car/TV/Tablet, iOS | Ngoài phạm vi chia sẻ đầu | TV từng thử nghiệm; chưa nghiệm thu/phát hành nền tảng này. Trình tự tương lai Phone → Car → TV → Tablet → iOS nếu được duyệt. |

## 2. Phát nhạc và phiên nghe
| ID | Chức năng | Windows v1.2.0 / Host Clean | Android Phone | Phần còn lại / nguồn |
|---|---|---|---|---|
| F01 | Nghe nhạc cục bộ/offline | CÓ | CÓ, từng PASS vật lý ở RC trước | Tái nghiệm thu bản mới; W, U, S0 |
| F02 | FLAC/ALAC, WAV/MP3/AAC, OGG/Opus | CÓ theo guide Windows; phạm vi codec/DAC cần ghi cụ thể | FLAC/ALAC từng PASS; WAV/MP3/AAC/OGG/Opus CXN đầy đủ | Không tuyên bố mọi codec/độ sâu bit trên Android; W, C, U |
| F03 | Play/Pause/Next/Previous, seek, volume | CÓ | CÓ, kiểm tra state native/UI | W, C, U |
| F04 | Queue, chọn bài kế, phát theo nguồn/phạm vi | CÓ | HT/SỬA: queue remote đang giữ URL cũ | STG0-03; S0 |
| F05 | Smart Shuffle/True Shuffle theo album/chống lặp; nguồn/Host shuffle | CÓ local; Host v2 proposal đã triển khai | SỬA: random lặp, guard nút | STG0-13; STG0-03; W, C, S0 |
| F06 | Repeat (Windows off/once/twice/one/all) | CÓ | Có repeat; đầy đủ mức parity CXN | W, U |
| F07 | Auto Continue/Autoplay, gợi ý tiếp theo | CÓ local; Host v2 API có | HT: API/emulator và owner PASS ở một số trường hợp; kiểm tra UI live, scope, queue | STG0-03/STG0-13, C, U |
| F08 | Khôi phục bài/queue/vị trí nghe | CÓ | SỬA: position persistence khi vào nền/force-stop | STG0-08; W, S0 |
| F09 | Fade in/out, audible scrubbing | CÓ theo guide | CXN parity | W; không thêm mới |
| F10 | Sleep Timer (hẹn giờ dừng, hết bài) | CÓ trong mã PlaybackOptionsPopover | CXN phiên bản Android | SRC; không thêm mới |
| F11 | Phát nền/khóa màn hình/Media Notification | Windows phát khi thu nhỏ CÓ | SỬA: wake mode, notification permission, lifecycle | STG0-08; U, S0 |
| F12 | Điều khiển thiết bị âm thanh / audio focus / chuyển ngõ ra | CÓ đường native Windows; DAC/Exclusive test vật lý còn thiếu | Media3 có; audio focus/đổi thiết bị CXN đầy đủ | S0, W1; không claim mọi DAC |
| F13 | Phát remote FLAC/ALAC trực tiếp | LAN CÓ; Host v2 Clean cần test packaged/physical | CÓ từng chạy; SỬA queue URL và reconnect | C, U, S0; STG0-03/04/07 |

## 3. Thư viện, playlist và dữ liệu
| ID | Chức năng | Windows | Android | Phần còn lại / nguồn |
|---|---|---|---|---|
| L01 | Nhập file/thư mục, quét thư viện, quản lý nguồn | CÓ | Local Library CÓ; chi tiết file picker/rescan theo build cần test | W, U |
| L02 | Bài hát, album, nghệ sĩ, thư mục, chi tiết album/artist | CÓ | CÓ các luồng Library/Artist từng UAT; folder parity CXN | W, U |
| L03 | Tìm kiếm, Unicode/không dấu, lọc, sắp xếp | CÓ Windows | CÓ tìm kiếm; parity lọc/sort CXN | W, U |
| L04 | Album coverflow 3D, grid; sắp disc/track | CÓ theo guide | CXN parity | W |
| L05 | Thư viện nguồn local/Host, duyệt catalog từ máy đã ghép | CÓ (nguồn máy chủ) | CÓ; SỬA trạng thái đồng bộ/reconnect | STG0-04/07; W, C, S0 |
| L06 | Playlist tạo/sửa/xếp lại, ảnh bìa, mô tả, chặn trùng | CÓ | CÓ cấu trúc local; chi tiết parity CXN | W, S0 |
| L07 | Playlist bài từ Host | Windows hỗ trợ luồng nguồn remote theo hồ sơ UXR; retest trên Host Clean | SỬA: FK chỉ cho phép local tracks | STG0-05; S0 |
| L08 | Favorites, chọn nhiều, thao tác hàng loạt | CÓ Windows | CXN đầy đủ trên RC14; không suy từ UI chung | W |
| L09 | Metadata, ảnh bìa tùy chỉnh, không sửa file nguồn | CÓ override SQLite | Đọc/hiển thị metadata/artwork CÓ; chỉnh sửa override CXN | W, U |
| L10 | Quản lý file thiếu, Relink, Rescan/Watch, Exclusions | CÓ Windows | CXN parity | W |
| L11 | Xóa khỏi thư viện (không xóa file gốc mặc định) | CÓ; Recycle Bin là thao tác riêng | Chưa có API removeTracksFromLibrary theo S0; chỉ bổ sung nếu xác minh là yêu cầu cũ đang làm dở, không tự thêm dưới Feature Freeze | STG0-05 |
| L12 | SQLite, backup/migration, giữ thư viện khi cập nhật | CÓ; Host Clean schema v14 cô lập, rollback dùng backup Stable v1.2.0 | SỬA backup playlist theo track identity không chỉ UUID; test migration/restore | STG0-05/15; S0, W1 |
| L13 | Lịch sử nghe, thống kê top bài/album/nghệ sĩ/thời lượng | CÓ Windows | CXN đầy đủ trên RC14 | W |
| L14 | NỐT Recap | CÓ Windows Stable; bảo vệ dữ liệu | Triển khai/mục hiện có theo kế hoạch, parity CXN | ĐB trên candidate chia sẻ; không polish/mở rộng; R, P |
| L15 | Editorial Playlist Gallery 7 cards | CÓ, Protected R19 | Kế thừa/HT: kiểm tra mức tương đương và responsive, không buộc copy Windows | R, W1, U |

## 4. Giao diện phát nhạc và cá nhân hóa
| ID | Chức năng | Windows | Android | Phần còn lại |
|---|---|---|---|---|
| UI01 | Standard Now Playing | CÓ, Protected R19 | HT: RC14 đã giảm khoảng trống; cần test thực, controls, typography, waveform tĩnh, status bar | U, S0 |
| UI02 | Focus Vinyl: đĩa, cần kim/visual, radial lyrics, phổ ngoài đĩa | CÓ R19: 260 thanh và radial layout được bảo vệ | HT/SỬA: vị trí đĩa, artwork, vòng phổ, timestamp landscape; waveform/controls theo mode | U, S0 (STG0-13) |
| UI03 | Orbital: vòng phổ 360°, đĩa và immersive layout | CÓ R19 | HT: phân biệt Standard, kích thước đĩa, Fluid Wave/horizontal waveform, lyrics/toggles; nghiệm thu lại | R, U |
| UI04 | Waveform tĩnh để tua, progress/seek | CÓ: HybridWaveformSeekBar và waveform Mini | HT trên Standard; dữ liệu waveform Host endpoint còn WIP, không đưa hardcode dev | STG0-06, STG0-12; R, S0 |
| UI05 | Realtime audio visualizer/spectrum (không phải waveform tĩnh) | CÓ | HT: đã có dữ liệu phản ứng âm nhạc theo UAT trước; kiểm tra modes và không hiển thị giả | U, S0 |
| UI06 | MiniPlayer và Floating/NỐT Mini | CÓ Windows cả floating/desktop mini | SỬA: mini bar prev/next/waveform; test mini-player-live-waveform FAIL, xác minh actual trước sửa test | STG0-12 |
| UI07 | Lyrics nhúng/LRC/TXT, đồng bộ theo thời gian; nhập/chỉnh lời Windows nhiều encoding | CÓ Windows | Lyrics từ Host/local có luồng; parity import/edit/encoding CXN; kiểm tra chồng chữ | W, C, U |
| UI08 | Thanh điều hướng, Queue Drawer, Playback Options, Quick EQ, full-screen/ẩn UI | CÓ Windows | HT: contextual settings, ẩn UI không thoát nhầm, gesture chuyển mode/thoát, status bar | R, U; không mở rộng control mới |
| UI09 | Responsive portrait/landscape, keyboard/safe area | Windows resize/fullscreen CÓ đã UAT | HT/SỬA: cả 3 mode landscape và portrait Focus/Orbital từng FAIL, retest RC14; tránh overlap/cắt control | U, S0 |
| UI10 | Theme Light/Dark/System, accent, màu bìa; nền, avatar, opacity/blur, editorial font | CÓ Windows | Theme/artwork đã có; từng lỗi contrast/default flash; đầy đủ System, background và personalization CXN | W, R, U |
| UI11 | Power Saver/Reduced Motion | CÓ theo guide Windows | CXN; đo hiệu năng sau sửa | W, S0 |
| UI12 | Ngôn ngữ VN/EN, greeting theo thời gian | VN có Windows; EN/greeting CXN | Owner yêu cầu trước, hiện chưa đủ bằng chứng xác nhận full RC14 | U; không tự thêm dưới freeze |

## 5. Audio Core và Audio Lab
| ID | Chức năng | Windows | Android | Phần còn lại |
|---|---|---|---|---|
| A01 | Rust Native Audio Core và quản lý giải mã/PCM | CÓ, native build/tests PASS | Media3 + native Rust JNI đã dùng; FLAC/ALAC từng PASS; cần provenance libnot_core.so | S0, W1 |
| A02 | WASAPI Shared/Exclusive, Pure Audio | CÓ trong mã Windows; phần hardware DAC/Exclusive chưa nghiệm thu đầy đủ ở mốc release mới | Không suy rằng Android có WASAPI, không có bằng chứng USB DAC bit-perfect | SRC, S0 |
| A03 | EQ graphic 10 band, parametric 8 band, preamp/auto headroom, ReplayGain | CÓ Windows Audio Lab | CXN đầy đủ parity; không mở rộng Auto EQ | W, SRC |
| A04 | Signal Path (codec, PCM, sample rate, DSP bypass/output), audio info | CÓ mã Windows; mức xác minh từng output phải đo | CXN đầy đủ Android | SRC |
| A05 | Native Analyzer/Spectrum/Spectrogram | CÓ Windows; analyzer fix cherry-pick lên Host Clean, test PASS | Visualizer native khác analyzer offline; công cụ phân tích toàn diện CXN | W1, R |
| A06 | Audio Lab/Quick EQ nâng cao và claims lossless/bit-perfect | CÓ các chức năng Windows; không claim mọi đường xuất bit-perfect và DAC chưa test | HT/CXN tùy chức năng | Chỉ bảo vệ phần đã có, phần chưa xác minh ĐB trên candidate theo P |
| A07 | Audio Converter / encoder ngoài, DSD/SACD, USB DAC nâng cao, auto EQ | Converter từng có PoC/ngoài production; các mục còn lại chưa xác minh là tính năng Stable | Ngoài phạm vi, không bổ sung | P; không liệt kê như đã có |

## 6. NỐT Connect và hệ sinh thái
| ID | Chức năng | Windows / Host v2 | Android | Phần còn lại |
|---|---|---|---|---|
| C01 | Windows vừa phát local vừa làm máy chủ thư viện cá nhân | CÓ Stable; Host v2 Clean có code, cần kiểm thử đóng gói | Client, không coi là Host Android | W, C |
| C02 | LAN discovery, QR/JSON/manual/invite pairing, quyền kết nối | CÓ | CÓ, RC12/13 đã từng PASS nhiều cách; camera error exit SỬA | STG0-13; C, U |
| C03 | Catalog sync, lyrics, stream, seek, next/prev | CÓ | CÓ trong integration RC13; queue stale URL SỬA | STG0-03; C, S0 |
| C04 | Persistent host/device identity, dedup, reconnect không nhập lại | Host v2 có API/contract v2; Stable v1 chưa có toàn bộ tính năng v2 | SỬA/HT: sau đổi IP/mạng/ngày hôm sau; không re-enroll thay silent reconnect | STG0-04/07/11; S0, C |
| C05 | Disconnect, Forget, Revoke, token lifecycle | CÓ code; kiểm tra quyền và cách ly | SỬA: disconnect/probe/error badge, revoke invalid cache/session | STG0-07 |
| C06 | Host Shuffle & Host Recommendation (Auto Continue) | CÓ API v2 đang hoàn thiện, không thay queue local; v1 fallback | CÓ luồng; kiểm tra UI live, stale request và fallback nguồn | C, W1, U |
| C07 | Remote HTTPS qua Tailscale Funnel, chuyển LAN↔Internet | CÓ code Windows; không đưa ra candidate chia sẻ khi chưa qua gate | SỬA/ĐB: Remote 4G/5G từng FAIL, fallback /doremi-connect còn rủi ro; không mở WAN | STG0-03/10/14; S0, P |
| C08 | Wake/sleep policy Host, giữ máy thức nếu chọn | CÓ theo guide Windows | N/A Host policy; Android network wake đang sửa | W, STG0-08 |
| C09 | Google Drive cá nhân (OAuth, duyệt, stream, download offline) | CÓ Windows Stable | Đường OAuth/bridge tồn tại theo audit; đầy đủ chức năng CXN | ĐB trên candidate, không xóa dữ liệu/code; P, S0 |
| C10 | LAN/WAN waveform endpoint của Host | WIP đã checkpoint riêng, không trong clean candidate | Client cần xác minh đường sử dụng và fallback | SỬA STG0-06; không hardcode FFmpeg dev, xử lý timeout/cache; chỉ tích hợp nếu thuộc tính năng cũ, không mở rộng |

## 7. Cài đặt, cập nhật, quyền và vận hành
| ID | Chức năng | Windows | Android | Trạng thái |
|---|---|---|---|---|
| M01 | Installer NSIS, Portable EXE/ZIP, shortcut, mở file từ Explorer | CÓ Stable (unsigned) | APK debug/release RC14 đã có; release lineage/reproducibility cần kiểm tra | W, W1 |
| M02 | Incremental/Delta updater, kênh Stable/Beta/Dev, What’s New | CÓ Windows; ưu tiên tải delta, fallback full có xác nhận, retry không phải byte resume | CXN updater tương đương; không tự thêm | R, W |
| M03 | Local-first, hạn chế telemetry, lưu dữ liệu riêng | Định hướng và kiểm tra kỹ thuật hiện có; không dùng làm claim kiểm chứng toàn diện | Có dữ liệu local; review quyền/logs trước pilot | P |
| M04 | Bộ giấy phép/third-party notices | SỬA bổ sung Symphonia, encoding_rs, electron-updater, ALAC notices... | SỬA notices AndroidX/Media3/ZXing/Rust; asset rights | STG0-09; chưa được xác minh quyền phát hành |
| M05 | Release feature gating | Windows Stable giữ nguyên | HT candidate: chặn route/deep link/service/API/endpoint cho phần ĐB, preserve data | STG0-14; T06 |
| M06 | Resource/hiệu năng, cache, đo stress | Có tối ưu virtualization/power; retest Host Clean | Emulator đã có số đo; Honor chưa đo vật lý; không claim máy cấu hình nào cũng mượt | S0, W1 |

## 8. Những việc đang chờ sửa/hoàn thiện: Issue Ledger
| Issue | Trạng thái sau Wave 1 | Đầu việc Đợt 2/3 |
|---|---|---|
| STG0-01 | RESOLVED_ON_CLEAN_BRANCH | Host v2 tách IPX; duy trì parity R19; packaged/physical regression vẫn phải chạy |
| STG0-02 | RESOLVED_LOCAL_CHECKPOINT | Android snapshot/commit; không tự push remote Windows; provenance native binary |
| STG0-03 | OPEN | Queue remote không đóng cứng URL; nguồn/endpoint hiện hành và stale guard; không mất queue |
| STG0-04 | OPEN | Refresh Host DHCP/IP, discovery/mDNS và reconnect đúng thiết bị |
| STG0-05 | OPEN | Playlist remote FK, stable Track Identity khi scan, backup/restore; remove khỏi library chỉ nếu yêu cầu cũ |
| STG0-06 | OPEN | Waveform endpoint WIP: không hardcode FFmpeg, xử lý timeout race, giới hạn cache và fallback; chưa tích hợp sạch |
| STG0-07 | OPEN | Disconnect/revoke, stale credential/badge, probe LAN, trạng thái đúng |
| STG0-08 | OPEN | Android background/network wake phù hợp, notification permission theo hệ điều hành, persist playback position |
| STG0-09 | OPEN | Hoàn thiện quyền và notices, cô lập assets chưa rõ quyền, không tự xóa; chặn chia sẻ đến khi đạt |
| STG0-10 | OPEN / REMOTE DEFERRED | Fallback /doremi-connect RC14 vẫn có nhánh rủi ro, Remote restart; sửa phần chung nếu ảnh hưởng LAN, không mở WAN |
| STG0-11 | OPEN | Test reconnect dùng token cũ thật sự, không ghép lại bằng invite mới; 5 kịch bản |
| STG0-12 | FAIL | MiniPlayer regression 77/78; kiểm tra actual waveform rồi chữa chức năng hoặc test đúng |
| STG0-13 | OPEN | Shuffle không lặp, debounce/guard, camera QR lỗi, landscape timestamp và các lỗi UI hiện có |
| STG0-14 | OPEN | Tắt thật chức năng ngoài phạm vi trên candidate: Remote, Drive, Recap; dữ liệu/code giữ nguyên, test T06 |
| STG0-15 | MITIGATED_ISOLATED | Profile Host v2 schema v14 riêng; rollback dùng backup v1.2.0; không bắt buộc downgrade DB v14 |
| STG0-16 | BLOCKED/NOT_RUN | Honor X9e Pro/physical UAT, DAC/WASAPI Exclusive; không đổi thành PASS dựa emulator |

13 issue records còn mở/chưa chạy (03–14 và 16), trong đó có công việc test/compliance chứ không phải 13 lỗi runtime đã tái hiện.

## 9. Năng lực đang hoàn thiện và phạm vi đóng băng
**Đang hoàn thiện bản triển khai sẵn:** Windows Host v2 clean (packaged + physical, API compat); Android Phone local/media lifecycle, library/data, LAN reconnect, Standard/Vinyl/Orbital, MiniPlayer, waveform, QR và adaptive. Đợt 2 đã đề xuất gom Wave 2–4; kiểm thử nội bộ từng phân hệ nhưng một UAT tổng. Đợt 3 tập trung compliance và release-quality gate, không thêm tính năng.
**Tạm đóng băng bản chia sẻ:** Remote Internet, Google Drive, Recap, công cụ âm thanh nâng cao chưa xác minh, recommendation nâng cao không ổn định; code và dữ liệu được bảo toàn. Không đánh đồng tạm khóa với xóa khỏi Stable.
**Không làm mới:** Car/TV/Tablet/iOS trước khi Phone đạt; NAS/SMB/Jellyfin/Navidrome/Drive mới, DSD/SACD, USB DAC bit-perfect nâng cao, auto EQ, share room/social, streaming catalog, tài khoản/payments/ads, redesign IPX, framework migration. Converter experimental không promote.
Không tự đưa chức năng Windows còn thiếu trên Android thành yêu cầu bắt buộc nếu chưa từng được duyệt.

## 10. Gate và nguồn
Bản Stable được bảo vệ, nhưng W1 chỉ đạt kiểm tra nền mã nguồn. Trước mở rộng pilot: không lỗi nghiêm trọng/cao; T01–T08 theo kế hoạch v0.3 phải đạt, quyền sử dụng và phân phối đã xác minh. Physical UAT phải thực hiện trên build định danh được. Không dùng test count để thay cho kiểm tra UX thực.
- W: https://github.com/Skibida-nana/DoReMi-/blob/1f62719ff627a4bae094182cb10c3dd408d58fb5/docs/USER_GUIDE.md
- R: https://github.com/Skibida-nana/DoReMi-/blob/d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a/docs/release/NOT_PROTECTED_FEATURE_CONTRACT.md
- C: https://github.com/Skibida-nana/DoReMi-/blob/d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a/docs/cross-platform/NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md và NOT_CROSS_PLATFORM_COMPATIBILITY_MATRIX.md cùng thư mục (RC13, không đại diện mọi RC14/clean build).
- SRC: src/renderer/src/components/PlaybackOptionsPopover.tsx, src/renderer/src/pages/AudioLabPage.tsx, src/renderer/src/player/native-audio-adapter.ts ở 1f62719.
- S0: báo cáo do owner cung cấp (Pasted text(20261226-075137).txt).
- W1: NOT_WAVE1_INTEGRATED_REPORT.md do owner cung cấp dưới dạng Pasted text(20261226-114233).txt.
- U: kết quả owner UAT RC8–RC13 và yêu cầu trước đây; cần retest RC14.
- P: NOT_DEVELOPMENT_PLAN_v0.3.md + NOT_TECHNICAL_ACCEPTANCE_APPENDIX_v0.3.md.
Giới hạn: không có local Android checkout/log gốc để kiểm kê từng menu, mỗi claim CXN cần Anti xác minh trực tiếp. Không bổ sung chức năng hoặc sửa code trong lần lập sổ. Danh sách không phải tuyên bố pháp lý/bit-perfect/đã sẵn sàng phát hành. Giữ các trạng thái theo phiên bản; cập nhật từng ID sau mỗi đợt bằng evidence và kết quả thực tế.
