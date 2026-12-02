# Danh mục tùy chọn và cấu hình DoReMi

> **02/12/2026 · D09/D11/D13.** Bảy nhóm ở cuối là cấu trúc đã duyệt. Phân bổ setting cụ thể và session/default còn review. Giữ Profile, Audio Lab, A/B, headroom, khóa/default đã có và dùng contextual links chung owner. Data & Privacy dẫn tới Backup/Restore khi được triển khai; hoãn UI Converter/Analyzer nâng cao. [Hợp đồng](DOREMI_PRODUCT_DECISION_CONTRACT.md)

## Quy ước lưu, áp dụng và nâng cấp

**P** là `UiStore.preferences` và SQLite `app_preferences.personalization` qua `ProfileService`; `doremi_personalization_prefs_v1` dùng hydrate/fallback renderer. Các dòng P có scope profile/app, apply vào renderer ngay và sync IPC, trừ khi ghi khác. Giữ key và cách normalize data cũ và unknown, di chuyển UI chỉ cần sửa đường vào. Khi không có reset riêng, giữ giá trị hiện có và trả về mặc định qua nút tương ứng nếu cần. **Q** là `PlaybackQueueController` runtime với mirror P cho defaults hiện hành. **C** là Connect repo/store, SQLite và DPAPI tùy loại. **S** chỉ tồn tại trong phiên. Không reset lại preference hợp lệ khi nhóm giao diện thay đổi. [UiStore](../../src/renderer/src/stores/ui-store.ts) [ProfileService](../../src/main/services/profile-service.ts) [Connect repo](../../src/main/services/connect/connect-repository.ts)

| ID đang dùng · Nhãn/đường vào | Owner, mặc định, phạm vi | Validate, apply/reset, trùng, nâng cấp | Test |
|---|---|---|---|
| `themeMode` · Tối/Sáng, Profile | P, `dark` | Enum dark/light, đổi palette ngay, giữ enum qua upgrade | `stage5-profile-stats` |
| `accentPresetId`, `customAccentHex` · Màu chủ đạo, Profile | P, `violet`/`null` | Preset hợp lệ hoặc màu hex đã normalize, chọn preset bỏ override theo luồng UI; bảo toàn lựa chọn | `dynamic-color`, profile |
| `homeBackgroundMode`, `customBackgroundUrl`, `customBackgroundHash` · Nền Trang chủ, Profile | P + file quản lý, `dynamic`/`null`/`null` | `default/dynamic/custom`, custom cần file hợp lệ, JPG/PNG/WebP ≤10 MB, remove quay về dynamic nếu đang custom; giữ asset reference | `stage5-profile-stats` |
| `dynamicAlbumColors` · Màu động theo ảnh bìa, Profile | P, bật | Boolean, áp palette; hook UI chung. Giữ qua upgrade | `dynamic-color` |
| `vinylAnimation` · Animation đĩa than, Profile | P, bật | Bool normalize và effective policy theo reduced motion/activity/hidden; giữ lựa chọn lưu | `phase667-fix4-playback-diagnostics`, `phase43-runtime-lifecycle` |
| `reducedMotion`, `reduceMotionStaticGif` · Giảm chuyển động & khung GIF tĩnh, Profile | P, tắt/bật; có OS media query | Boolean, apply ngay; khung GIF tùy chính sách motion, không ghi đè OS | `phase43-runtime-lifecycle`, `phase667-fix3-focus-vinyl-ui` |
| `backgroundEffects`, `uiQualityPreset` · Ánh sáng nền/Hiệu năng giao diện, Profile | P, bật/`balanced` | Boolean/enum (bao gồm `power-saver`); apply qua animation policy | `phase43-runtime-lifecycle` |
| `editorialTypography.enabled`, `.topText`, `.bottomText`, `.fontSizeScale`, `.opacity` · Chữ nền Trang chủ, Profile | P, bật, YOUR MUSIC/YOUR WORLD, `1`, `0.18` | NFC/text ≤48, clamp kích thước/opacity, reset typography; apply liên động Home | `editorial-typography` |
| `editorialTypography.selectedFontId`, `editorialFonts` · Font tùy chỉnh, Profile | P + file, `null`/rỗng | Font hợp lệ TTF/OTF/WOFF/WOFF2 ≤15 MB, ID khớp danh sách; chọn mặc định/xóa an toàn | `editorial-typography` |
| `displayName`, avatar fields · Tên/Ảnh đại diện, Profile | `user_profile` + files/fallback, Người nghe nhạc/không avatar | NFC, max 48 ký tự, ảnh được kiểm tra ≤10 MB, GIF cho avatar; xóa ảnh qua service. Giữ liên kết asset | `stage5-profile-stats` |
| `transition.enabled`, `.durationSec` · Chuyển bài mượt và Thời lượng, Settings Playback/Player | P, `false`/`1s` | `{0.5,1,2,3}s`; chọn duration có thể bật Fade; apply vào engine, không đổi volume gốc | `stage5-audio-fade` |
| `playbackControls.shuffleEnabled` · Trộn bài, Settings/Player | Q+P, tắt | Boolean; apply lên upcoming, giữ thứ tự lưu. Dùng cùng owner qua các lối vào | `phase2-playback-queue`, `phase44-polish-shuffle-queue-overlay` |
| `playbackControls.repeatMode` · Lặp, Settings/Player | Q+P, `off` | `off/once/twice/one/all`, count runtime; enum normalize giữ dữ liệu cũ | `phase2-playback-queue` |
| `playbackControls.autoNextEnabled` · Tự chuyển bài, Settings/Player | Q+P, bật | Bool; apply next tự nhiên, policy manual khác; duplicate path cùng owner | `phase2-playback-queue` |
| `autoContinueEnabled` · Tự phát tiếp, Settings Playback | P + Engine, bật | Bool; kiểm intent/repeat/queue, hỗ trợ same-source qua resolver | `phase611-fixes-and-playback` |
| `volume`, `muted` · Âm lượng/Tắt tiếng, Player/Mini | Engine/S, `0.85`/tắt mute desktop | Clamp gain, apply ramp; UI fallback có default riêng; không thấy lưu session durable | `volume-slider`, `audio-engine` |
| `nowPlayingMode`, `nowPlayingRightTab`, `focusLyricsBrowse` · Focus/Standard, Lyrics/Queue/Info | UiStore/S, standard/lyrics/`null`; sessionStorage | Normalize enum/track browse, restore trong session nếu hợp lệ | `phase43-runtime-lifecycle` |
| `audioLab.enabled` · Audio Lab / Equalizer DSP, Settings/Audio Lab/Quick EQ | P, tắt | Bool, bypass chỉ tầng EQ theo graph; dùng chung owner; reset toggle | `phase7-audio-dsp` |
| `audioLab.activeSlot`, `.slots.*.mode`, `.slots.*.graphicGainsDb`, `.slots.*.parametricBands` · Slot A/B / Graphic/Parametric, Audio Lab | P v1, A, graphic, flat/anchors mặc định | Clamp gain/frequency/Q theo shared DSP và sample rate; apply live, có copy/reset bands/slot; giữ slot/preset của người dùng | `phase7-audio-dsp` |
| `.slots.*.preampDb`, `.autoHeadroom` · Preamp/Tự chừa headroom, Audio Lab và Settings | P v1, `0 dB`/tắt từng slot | Clamp gain, bool; live per slot; reset slot về Flat | `phase7-audio-dsp` |
| `.slots.*.activePresetId`, `.customPresets` · Preset, Audio Lab/Quick EQ | P v1, `sys-flat`/rỗng | Validate nội dung/tên và ID, lưu/rename/copy/delete; giữ custom preset khi upgrade | `phase7-audio-dsp` |
| `audioLab.spectrumEnabled` · Spectrum, Audio Lab | P v1, bật | Bool; visualizer theo vòng đời hiển thị | `phase7-audio-dsp` |
| `replayGain.mode`, `.preventClipping` · ReplayGain/Tự tránh clipping, Settings Playback | P, `off`/bật | Enum `off/track/album`, bool, clamp gain, phụ thuộc tag/peak; live | `phase7-audio-dsp` |
| `library_roots.auto_watch` · Theo dõi thư mục, Library Sources | LibraryRoot repo per root, bật | Boolean; Main watcher reconcile. Start/stop theo root; không đổi state của root cũ | `library-service`, migrations |
| `libraryTab`, query/filter/sort/Folders scope · Library | UI/S, `songs`, rỗng, `all`, `recent`; Folder sort track number/subfolder tắt | State tạm, reset theo mount; cần thiết kế migration nếu sau này lưu theo source/view | `phase521-ui-guide-sync`, `phase52-stability-integrity` |
| Host enabled/name/port/max active clients · Tổng quan Server | C per Host, tắt, default name từ contract, `48620`, `3` | Main validate bounds, config/lifecycle update; tắt Host là state rõ. Giữ config/ports hợp lệ | `phase61-connect-lifecycle-auth` |
| `connect.host.power_policy` · Chính sách nguồn, Server | C per Host, `follow-system` | Ba enum, apply reconcile khi trạng thái thay đổi; reset về Theo hệ thống. Client không được ghi Host power | `phase65-power-management` |
| Shared roots/quyền device/tên/revoke, remote permission · Server Nguồn/Thiết bị | C, deny đến khi share/pair/permission; per root/device | Role/Host assignment; apply/revoke fail-closed và invalidate cache; tuyệt đối không reset sang allow | `phase62-security-pairing`, `phase63-remote-security` |
| Remote access/acknowledgment/public port · Server Tổng quan | C per Host, disabled/false/default `443` ở UI | Explicit consent, provider, port whitelist và verified endpoint; disable/dọn route sở hữu; giữ quyền hợp lệ/verify lại | `phase63-tailscale-provider`, `phase65-physical-uat-regressions` |
| `connectionMode`, remembered Host, resume target · Server Connect | C per remembered Host; fallback `lan-only`, auth refs và pinned identity | Auto/LAN only/Remote only qua eligibility và permission. Forget/revoke explicit. Derive active transport từ runtime | `phase64-smart-connection-selection`, `phase613-remote-search-state` |
| Codec trust, system PATH, packs · Backend/probe About | Codec Manager; PATH opt-in (mặc định tắt), store riêng dưới userData | Validate checksum/signature/PE/health và allowlist; probe lazy, no product pack editor | `codec-manager`, `codec-phase45-integration` |
| Phạm vi/bắt đầu/dừng/xuất Diagnostics, advanced Server report · Settings/Server | S/dev, idle, Combined mặc định theo UI, trace bounded | Schema allowlist, local native save và redaction. Ranh giới Release W11 | `phase667-fix4-playback-diagnostics` |

Playback Diagnostics/Guide/About là sections hiện hành, không phải preference. Settings Library hiện đọc DB path/count, Data & Backup là nội dung mô tả. Sleep Timer chưa có preference sản phẩm. [SettingsPage](../../src/renderer/src/pages/SettingsPage.tsx) [ProfilePage](../../src/renderer/src/pages/ProfilePage.tsx) [AudioLabPage](../../src/renderer/src/pages/AudioLabPage.tsx) [ServerPage](../../src/renderer/src/pages/ServerPage.tsx)

## Bảy nhóm đã duyệt

1. **Appearance** mở quyền truy cập tới theme, font, background và motion của Profile. Giữ Profile là bề mặt được bảo vệ.
2. **Playback** chứa tùy chọn lâu dài như Fade và defaults được chốt. Đưa session actions về Player. Hành vi hiện tại của Q+P cần quyết định trước khi đổi.
3. **Audio** tổ chức ReplayGain, DSP toggle và link Audio Lab. EQ chỉnh trực tiếp ở Audio Lab/Quick EQ cùng owner. Quality info có ở Track Info và Now Playing.
4. **Library** đặt nguồn import, auto-watch và lối tới quản lý scan/missing. Giữ chỉ số và path kỹ thuật theo ngữ cảnh hỗ trợ.
5. **Connect** có điểm vào quản trị rõ ràng, dùng lại Server workflows hiện có. Chỉ hiển thị Remote/provider tùy trạng thái và quyền.
6. **Data & Privacy** giải thích local data và cho thao tác backup/restore sau W11. Phạm vi backup cần thông tin dễ đọc và quyền rõ ràng.
7. **About & Help** giữ build ID, hướng dẫn offline và thông tin hỗ trợ. Developer diagnostics có boundary riêng.

Dựng thử navigation thông qua nhóm và lối tắt, đo thời gian tìm setting ở W07. Chỉ nghiên cứu Settings Search nếu phép thử vẫn cho thấy khó tìm. [Kiến trúc thông tin](DOREMI_INFORMATION_ARCHITECTURE.md)

## W03 · Nhóm và nguồn giá trị

Bảy nhóm D09 tiếp tục dùng owner trong inventory. Contextual links chỉ đổi route/group/tab; UI Settings/Player/Profile/Audio Lab gọi cùng action. Runtime Repeat/Shuffle/Auto Next thuộc queue; giữ keys/defaults đã có, precedence giữa runtime restore và persisted default còn review. Fades/DSP qua UiStore/ProfileService, không reset preset khi điều hướng. Sleep Timer thuần phiên ở Player. Metadata/source operations thuộc Library, quyền/Host thuộc Connect, Backup/Restore mở từ Data & Privacy và main validate. AC11 kiểm đồng bộ hai chiều qua deep links, defaults và offline guide. [IA](DOREMI_INFORMATION_ARCHITECTURE.md)
