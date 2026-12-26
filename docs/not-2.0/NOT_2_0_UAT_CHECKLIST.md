# NỐT 2.0 — COMBINED PHYSICAL UAT & RELEASE CHECKLIST
Ngày lập 26/12/2026 (VN) | Template 1.0 | Mọi test dưới đây đang NOT_RUN. Không có build được nghiệm thu trong tài liệu này.

## Metadata bắt buộc (điền sau M09)
- Candidate ID / ref / version/tag:
- Windows installer + portable path / SHA-256 / signing state / WebView2 / OS / PC:
- Android APK path / SHA-256 / versionName/versionCode / package/ABI/lineage / OS/Honor model:
- Rust toolchain / lockfile / build manifest:
- Test network/DAC/device/output, dataset ID+hash, test profiles & rollback snapshot:
- Owner / executor / reviewer / date-time:
- Approved MUST/defer/delta list and decision IDs:
- Benchmark baseline and result paths:
- Old Stable backup verified:
- Mandatory statuses: [PASS] [FAIL] [NOT_RUN] [BLOCKED] [N/A]. N/A needs approved platform/scope and reason. SKIP automated requires explicit why and mapped coverage; never PASS. For NEW gated: when disabled, X01–X07 N/A only with scope decision, X08 remains mandatory. No requirement declared optional just because device/API is unavailable. 
- Each test must attach artifact SHA/ref, actual outcome, screenshot/log/command/time or case ID. User subjective check and agent automation separate. Copy this file per candidate; no overwriting prior RC evidence. Verify all supported legacy feature IDs from sổ kiểm kê/contract, adding any missing test cases at M00. Existing stage tests T01–T08 remain unless equivalent documented.

## Full matrix (internal agents run automated and objective physical tests; owner grouped UAT below)
W = Windows Tauri candidate; P = Android Phone. BOTH includes automation as feasible plus real device evidence. "physical" requires actual hardware beyond emulator. Rows group tasks; PASS only when all relevant subcases PASS (platform differences documented). 

### A · Audio & playback (10)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|A01|MUST W/P · AUTO + physical|Play representative FLAC/ALAC/WAV/MP3/AAC/OGG/Opus per verified platform matrix, local & LAN where enabled, including invalid/corrupt file.|Each supported codec starts/ends correctly, clear unsupported/error, no crash. Record sample rate/channel/bitdepth + decoder; never mark unsupported as tested.|NOT_RUN · ___|
|A02|MUST W · AUTO + DAC|Decode reference PCM fixtures FLAC 16/44.1, 24/96, 24/192 where supported, ALAC and WAV; compare decoded sample count/checksum with known reference at correct boundary.|PCM matches reference in tested no-DSP path; report actual boundary and unsupported hardware separately.|NOT_RUN · ___|
|A03|MUST W/P · AUTO+physical|Play/pause, volume, prev/next, seek, fast consecutive taps during local and LAN playback; repeat same control through mini/notification where supported.|Correct track/position/volume, no stale events or double command, seek accuracy tolerance recorded, source unaffected.|NOT_RUN · ___|
|A04|MUST W/P · AUTO+physical|Play list of 30+ tracks, move queue item, select next, play from search/album/playlist, rapid track change, pause/restart app.|Queue/order and current track persist, no wrong track or single-item premature stop beyond contract, first audible timings recorded.|NOT_RUN · ___|
|A05|MUST W/P · AUTO+physical|Shuffle full defined scope, repeat modes approved per platform, autoplay/Host recommendation within intended scope, test empty/single/all and rapid taps.|No repeats within cycle per contract, predictable repeat, no outside-scope track, queue transitions exactly once.|NOT_RUN · ___|
|A06|MUST W · DAC/physical|Exercise WASAPI Shared/Exclusive and Pure Audio with actual supported devices; switch output, unplug DAC/change default, check fallback, output volume/format.|No crash/lock, correct fallback and visible actual format. Do not claim bit-perfect hardware without actual measurement path; unsupported exclusive case explicitly N/A approved or BLOCKED if required.|NOT_RUN · ___|
|A07|MUST W; P only approved · AUTO+physical|Test EQ, ReplayGain, preamp/headroom, bypass, Signal Path and EQ toggle with reference input and output route. Fade/audible scrubbing/sleep timer where approved.|Expected DSP applied/bypassed without clipping/regression, controls accurate, route format honest; sleep/fade behavior matches protected contract.|NOT_RUN · ___|
|A08|MUST W/P · AUTO+physical|Switch rapidly across local and remote, background and resume, simulate slow IO/timeout and invalid codec.|Correct current source, no UI stale track, playback recovers or gives clear error; no hang; no unapproved format conversion.|NOT_RUN · ___|
|A09|MUST W/P · AUTO+physical|Close/reopen and force/process kill after intentional pause, restore track+queue+position+settings; test Windows minimize/restore and Android service lifecycle.|No duplicate playback authority; restore correct session within agreed position tolerance, independent devices.|NOT_RUN · ___|
|A10|MUST W/P · AUTO+visual|Play actual changing signal then silence, waveform static seek, realtime FFT/peak, mini waveform, rapid track switch, unavailable waveform and timeouts.|Actual frame data follows track/silence, static waveform stable and seek correct, no fake spectrum/stale bar; timeout fallback, no audio blockage. Reproduces STG0-06/12.|NOT_RUN · ___|

### L · Library, data & migration (9)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|L01|MUST W/P · AUTO+physical|Import approved files/folders incl multilingual filenames, multi-disc, missing/invalid paths, permissions and rescan.|Correct tracks/counts/albums; errors actionable, root paths not exposed unnecessarily, no source modifications.|NOT_RUN · ___|
|L02|MUST W/P · AUTO+physical|Browse track/album/artist/folder (approved only), Unicode/no accents search, filter/sort, large paginated library, return scroll.|Expected results/order, no duplicates/corrupt labels, no lag blocking playback; positions preserved.|NOT_RUN · ___|
|L03|MUST W/P · AUTO+physical|Create/edit/reorder playlist with local+authorized Host tracks, duplicate guard and write transaction.|Exact order/IDs after relaunch and rescan; no FK error/missing entries. Unavailable marked, not silently deleted.|NOT_RUN · ___|
|L04|MUST per platform · AUTO+physical|Favorites, selection/metadata override/artwork per approved capabilities; update tags/override in clone, source file SHA.|Changes persist; no unintended modification of original file; missing capability recorded per baseline.|NOT_RUN · ___|
|L05|MUST W; P approved extent · AUTO+physical|Relink renamed/moved file, remove from library vs explicit delete/recycle, exclusions/watch and missing file.|Correct identity retains playlists; library removal never deletes original by default; no silent file operations.|NOT_RUN · ___|
|L06|MUST W/P · AUTO|Create consistent source backup, import copy of Stable and clean/Android profiles into separate new profile; compare each entity IDs/counts/order/fields.|All MUST mappings accurate incl history/recap/theme/EQ/session, source DB SHA unchanged, protected forward schema safe.|NOT_RUN · ___|
|L07|MUST W/P · AUTO|Migrate/rescan same clone twice, inject interrupted write/corrupt fixture/schema mismatch/read-only/low space; rerun/recover.|Atomic/no partial promotion, no duplicate playlists/IDs, old backup unchanged, useful error.|NOT_RUN · ___|
|L08|MUST W/P · AUTO|Restore backup into separate profile and run integrity_check/foreign_key_check; compare original counts/order/checksums.|All integrity checks valid, data exactly or reviewed mapped, secrets remain protected, old Stable restores.|NOT_RUN · ___|
|L09|MUST W/P · AUTO+physical|Same name different recordings/masterings, identical copy different path, offline/unavailable sources, network disconnect during remote playlist edit.|Never merge wrong editions/select unauthorized, preserve queue/edit or show pending conflict, error not hidden.|NOT_RUN · ___|

### N · Host & network (12)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|N01|MUST W/P · BOTH|Start Host, scan LAN, verify reachable server identity/catalog and progress/cancel.|One correct Host discovered, actual connectivity, no fake connected; timeout gives reason and action.|NOT_RUN · ___|
|N02|MUST P · physical camera+AUTO|Pair via QR camera and image (valid/invalid/inverted where supported), cancel or deny camera.|Valid pairing works; invalid/permission/cancel exits with feedback, no stalled spinner; physical camera actual.|NOT_RUN · ___|
|N03|MUST W/P · BOTH|Pair via valid manual invite/IP/JSON alternatives; malformed/wrong expired invite, wrong Host.|Authorized joins correct Host, invalid denied, no new session on malformed data, alternatives reachable.|NOT_RUN · ___|
|N04|MUST W/P · BOTH|Close/reopen Client, reconnect using existing credential, no new invite.|Persistent same device identity, same Host, no typed IP and no duplicate devices; record auth evidence redacted.|NOT_RUN · ___|
|N05|MUST W/P · BOTH|Restart Host while Client previously paired, then bring Host back.|Automatically/explicit reconnect per contract without pairing again; existing queue and source resolve correctly.|NOT_RUN · ___|
|N06|MUST W/P · BOTH|Switch phone Wi-Fi off/onto other network then back; if WAN disabled try 4G/5G and inspect state.|No false connected; playback only available local data or defined error; reconnect when reachable; WAN path actually denied.|NOT_RUN · ___|
|N07|MUST W/P · physical+AUTO|Change actual Host DHCP address on test network, re-probe; use old credential and same ID.|Current endpoint resolves, no stale URL; no re-enrol/dedup problem, queued items still work.|NOT_RUN · ___|
|N08|MUST W/P · BOTH|Explicit client disconnect/forget, revoke from Host; stale token/replay direct API attempt.|No auto-reconnect after explicit disconnect/forget; revoked token denied, session/cache/socket invalid per policy; no secret log.|NOT_RUN · ___|
|N09|MUST W/P · BOTH|Browse catalog/artist/album/lyrics/artwork and remote FLAC/ALAC, Range/seek/next, simulate transient disconnect/timeout and stale URL.|Correct recording and seek; recover/clear error; no stale artwork/queue; waveform fallback does not block audio.|NOT_RUN · ___|
|N10|MUST W/P · physical|PC local playback and Android LAN playback concurrently; shuffle/autoplay on Host API, second client if supported.|Windows local track/queue unchanged, independent clients, request scoped to right source, no duplicate Host.|NOT_RUN · ___|
|N11|MUST W/P · BOTH|Remote playlist/queue survive rescan, Host restart, unavailable file and reappear; check actual approved compatibility matrix old/new builds.|Playlist/order/source IDs preserved, no invalid FK/404 stale URL; supported combos PASS, unsupported clearly rejected.|NOT_RUN · ___|
|N12|MUST W/P · physical REAL TIME|Pair once, test before closing, wait ≥24h actual elapsed with Host/phone usage and restart as setup, open app and resume/choose remote track with old token.|No manual code/IP, no duplicate, correct queue/song. Log start/end device clocks and build hash. Simulated time only supplemental, not physical PASS.|NOT_RUN · ___|

### D · Android lifecycle & native layer (5)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|D01|MUST P · AUTO+physical|Build APK from verified source/Gradle/Rust ABI manifest; install fresh and approved upgrade same lineage, verify Media3 native playback and UI state.|Correct package/versionCode/ABIs/assets, no fake runtime, no crash; production data isolated on test profile.|NOT_RUN · ___|
|D02|MUST P · physical|Playing Local then LAN, lock/unlock, background/switch apps repeatedly, media notification next/prev/seek, permission allow/deny.|No ANR/crash or unwanted stop; actual notification/audio state and controls consistent for allowed OS cases.|NOT_RUN · ___|
|D03|MUST P · physical|Incoming audio focus loss/call scenario with safe simulator or actual permitted setup, Bluetooth/headphone output change, disconnect.|Pause/duck/resume per contract, no loudness surprise or double playback; correct fallback.|NOT_RUN · ___|
|D04|MUST P · BOTH|Rotate portrait/landscape during playback, close/reopen/process death, preserve state; Android allowed lifecycle may stop service when force-stopped.|No lost queue or unexpected restart contrary OS rule; position persisted and manual resume correct.|NOT_RUN · ___|
|D05|MUST P · physical+logs|Monitor local/LAN playback while network transitions/background with battery restriction state noted; 30 lock/unlock cycles, check logcat/ANR.|0 crash/ANR, no unbounded wake/retry, no stale badge; reasonable battery metrics in P03/P04.|NOT_RUN · ___|

### U · UI/UX & Design System (12)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|U01|MUST W/P · VISUAL+physical|Open Home/Editorial Gallery, library/search/playlist states (empty/loading/error/offline/populated); try quickly resume/play.|Windows 7-card Gallery and protected sections; agreed new concept recognizable; no redundant/blocked controls, needed info clear.|NOT_RUN · ___|
|U02|MUST W/P · physical|Navigate Library artwork tap play, artist tap detail, Back once, preserve scroll and search without auto keyboard until intended.|No duplicate Back, wrong target, lost scroll; keyboard/focus behaves as owner contract.|NOT_RUN · ___|
|U03|MUST W/P · visual+physical|Standard Now Playing all controls+long titles, next/previous, static waveform seek, theme transitions.|Balanced layout, no cut/empty waste/overlap, static progress, correct now-playing mode and no flashing default colors.|NOT_RUN · ___|
|U04|MUST W/P · visual+physical|Focus Vinyl portrait and landscape/adaptive Windows, rotate and switch songs/lyrics; ring/artwork/needle per approved scope.|Disc properly sized/positioned, protected Windows radial lyrics/needle preserved, readable lyrics, no clipping/ring conflict.|NOT_RUN · ___|
|U05|MUST W/P · visual+physical|Orbital portrait/landscape and desktop, ring 360°/horizontal wave as approved, toggle lyrics/spectrum, pause and next.|Distinct from Standard/Vinyl, actual audio reaction, no fake frame, no overlaps or old track data.|NOT_RUN · ___|
|U06|MUST W/P · physical|Mode switch gestures/menu, swipe down exit (approved platform), fullscreen/hide UI, context-specific playback options/EQ/queue and hidden controls restore.|No unexpected exit, each mode options match capabilities, controls accessible, status bar hide/restore per contract.|NOT_RUN · ___|
|U07|MUST W/P · physical+visual|MiniPlayer prev/next/tap/open/seek, Windows Floating/NỐT Mini if protected; actual live waveform with playback and silence.|All controls functional and correct orientation, waveform responds/settles, no stale/overlay; fix STG0-12 validated.|NOT_RUN · ___|
|U08|MUST P · visual+physical|3 modes × portrait/landscape × dark/light (min 12 screenshots), small emulator viewport & Honor, system bars/safe areas, long VN/EN titles, timestamps, font scale.|0 cut or overlap/touch-edge inaccessible, no persistent black overlay/empty space, landscape distinctions and lyrics readability.|NOT_RUN · ___|
|U09|MUST W · visual+physical|Desktop min supported size, 1280×720, 1920×1080 or measured actual; 100/125/150% scaling, fullscreen/max/restore/resize.|No overflows, controls accessible, protected baseline layout intent preserved or approved delta.|NOT_RUN · ___|
|U10|MUST W/P · visual+physical|Switch theme light/dark/system/accent/artwork background, toggle controls/settings, lyrics/queue dropdowns, localization VN/EN if approved.|Readable contrast, no default blue/flash/hardcoded theme; selected preferences persist; no strings clipped.|NOT_RUN · ___|
|U11|MUST W/P · visual+physical|Lyrics long multi-line/seek transitions and no-lyrics loading/error, mini/immersive mode toggle, reduced motion/power saver if enabled.|No text overlap or stale line, fallback clear; offscreen motion stops; mode inputs stay usable.|NOT_RUN · ___|
|U12|MUST W/P · visual+review|Connect and settings: QR primary, LAN/manual/JSON alternatives, progress/cancel/error/reconnect, Audio Lab information and help for offline.|Discoverability and status accurate, no duplicate/misleading options; at least one independent task-based review + before/after shots; no mock data.|NOT_RUN · ___|

### X · New features (8, mandatory only if enabled)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|X01|NEW gated · BOTH|At known position save Moment via primary gesture and alternative menu, label, inspect waveform marker and list, replay from marker.|Correct position & ID, one simple action, marker aligned, playback unchanged until explicit jump; no audio copy.|NOT_RUN · ___|
|X02|NEW gated · AUTO+physical|Edit/delete Moment, seek, restart, backup/restore, missing file and same-title different master.|Metadata preserved/deletion correct, missing/ambiguous status; never bind wrong recording, no data loss.|NOT_RUN · ___|
|X03|NEW gated · BOTH|Paired Moment sync & offline edits/reconnect, conflicting edit/add/delete; revoke and direct access.|Deterministic merge policy or explicit conflict, no unauthorized sync, no duplicate/deleted resurrection; source audio untouched.|NOT_RUN · ___|
|X04|NEW gated · BOTH|Adaptive library view for Local & Host, same byte copy both, same title different editions, available/unavailable.|Verified exact copies only, distinct editions remain visible, source markers and actual playability correct.|NOT_RUN · ___|
|X05|NEW gated · BOTH|With exact local copy and reachable Host, play/seek; then Host offline and play from exact local.|Local priority works when rule active, same recording, no silent low quality/source switch; show unavailable if no valid source.|NOT_RUN · ___|
|X06|NEW gated · AUTO+physical|Queue/playlist with missing/copy/relinked files, Host revocation and retry, integrity mismatch.|Preserved IDs/order; deny revoked/unknown source; no wrong recording/duplicate; state actionable.|NOT_RUN · ___|
|X07|NEW gated · user validation|Run owner diary or 5–8 target tester protocol for Moments/Adaptive tasks, compare favorite+seek/source flow.|Report raw N/reuse/revisit/task completion, no market USP claim on small sample; M07 proposed threshold reviewed; PO decision BUILD/DEFER.|NOT_RUN · ___|
|X08|GATE regardless · AUTO|Disable experimental feature/route and try deep link/direct invoke/service API; backup containing Moments/identity records.|Disabled entry inaccessible; existing data kept/restorable, no hidden experimental background work. Auth intact.|NOT_RUN · ___|

### P · Performance, stability & UX metrics (6)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|P01|MUST W/P · measured|Cold/warm startup, 30+ local/LAN switches, search/scan task timings using same benchmark fixture and network.|Raw samples incl timeouts, median/p95 and stage timings; target/limits from master section 6.|NOT_RUN · ___|
|P02|MUST W/P · measured|Same packaged builds idle/playing/immersive; 10 min warm up; 3 modes on/offscreen, collect CPU/RAM full process tree/GPU/frame.|No material regression, reduced motion/offscreen stops; report Tauri total WebView2 not just main.exe; compare data.|NOT_RUN · ___|
|P03|MUST P · measured|30–60min matched audio/background/immersive on Honor, record brightness/network/thermal/battery, repeat where noisy.|No material battery/RAM regression, no wake storm; noise/caveat recorded; not emulator-only battery.|NOT_RUN · ___|
|P04|MUST W/P · measured+physical|≥2h mixed local/LAN soak, ≥30 min locked/background/rotation, ≥100 play/seek ops; capture logs and memory trend; include actual overnight N12.|0 crash/ANR and verified no unbounded resource growth, error/underrun logs resolved; no unsupported claims.|NOT_RUN · ___|
|P05|MUST W/P · AUTO+physical|Fault injection network timeout/Host restart, corrupt/missing file, stale response, limited space/cache, restart during operation on clone.|Graceful recovery or actionable bounded failure, no corrupted DB/queue/wrong data/deadlock; no token leakage.|NOT_RUN · ___|
|P06|MUST W/P · review|Compare baseline vs exact candidate using raw metrics and task outcomes, count package setup+installed size.|Quality gate: mandatory PASS, no material regression >10% comparable, ≥2 measurable technical improvements incl RAM or latency (proposed), ≥1 UX task improvement; owner-approved tradeoffs explicit.|NOT_RUN · ___|

### R · Release, platform and rollback (10)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|R01|MUST W · physical+AUTO|Run packaged Tauri installer on clean supported Windows with WebView2 documented, no Node/Electron/dev server; inspect payload/runtime processes and imports.|Launches offline where policy supports; no Electron/Node runtime bundled, no missing data/codecs/dev dependency.|NOT_RUN · ___|
|R02|MUST W · physical|Test approved NSIS/portable, shortcuts, taskbar/start, file association, single instance, tray/close/minimize/fullscreen.|Correct logo/app identity, independent profile and single instance per contract; portable works per scope.|NOT_RUN · ___|
|R03|MUST W · AUTO+physical|Install alongside old Stable and run first-run migration from verified clone, failure/cancel/retry; compare source and destination.|Source Stable/profile unchanged, correct counts, migration atomic, explicit result; old installer functional.|NOT_RUN · ___|
|R04|MUST P · AUTO+physical|Fresh APK and approved upgrade over old using same app ID/lineage/versionCode; verify ABI/artifacts and actual data migration.|Correct version and data preserved; no downgrade/untrusted signing, missing key=BLOCKED upgrade.|NOT_RUN · ___|
|R05|MUST W/P · AUTO+review|Verify packaged files SHA, SBOM/notices/rights, codec binaries, assets, app metadata and logs; rerun build from clean checkout.|Correct artifacts from verified commit, third-party notices/approved assets only, no private secrets; public distribution requirements verified separately.|NOT_RUN · ___|
|R06|MUST W · AUTO+physical|From Electron Stable migration route to Tauri full installer once (if needed), then test Tauri rcA→rcB updater with signed artifact.|Version/platform matches, explicit full upgrade/fallback, validated signature before install, correct executable after restart, original data preserved.|NOT_RUN · ___|
|R07|MUST W · AUTO+physical|Test delta-only download when an applicable patch exists, incompatible base fallback with consent; measure transferred bytes and compare hashes.|Correct patch result and signature, no silent full download; if protected delta unavailable, owner-approved limited release only, not parity PASS.|NOT_RUN · ___|
|R08|MUST W · AUTO+physical|Tamper update payload/signature/manifest, wrong version/target, disconnect mid-update, low space; cancel/resume or safe retry.|Reject untrusted/wrong artifacts, preserve previous executable/data, no stuck updater or unrequested downgrade; truthful retry vs byte resume.|NOT_RUN · ___|
|R09|MUST W/P · review+physical|Validate all candidate manifest entries and install exact SHA; run release package smoke; verify changelog/guide/known exceptions/version.|All final tested packages identifiable; no mutable same-version replacement, signing distinctions clear; owner approval recorded before public release.|NOT_RUN · ___|
|R10|MUST W/P · physical+AUTO|Simulate failed migration/update and rollback via verified old artifact/profile backup; compare hashes/count/order and local/LAN smoke.|Old Stable working; no forward DB downgrade attempt; rollback preserves newly collected data separately when appropriate.|NOT_RUN · ___|

### S · Security, rights & scope gates (4)
|ID|Phạm vi / tester|Thao tác|Kết quả PASS|Kết quả / Evidence|
|---|---|---|---|---|
|S01|MUST W/P · AUTO+review|Tauri capabilities/CSP, least privilege commands/file scopes/invalid paths; Android bridge input/auth/permissions, direct privileged API tests.|Unauthorized requests denied; no arbitrary shell/fs/remote privileged content; secure storage/redacted logs.|NOT_RUN · ___|
|S02|MUST W/P · review|Inventory actual Cargo/NPM/Gradle/codec/asset shipped tree; Symphonia/ALAC and other notices per rights ledger; asset provenance, sign requirements.|Unreviewed assets excluded; notices/rights evidence complete for audience; no external release with unresolved license/signing requirement.|NOT_RUN · ___|
|S03|MUST W/P · AUTO+physical|Pair and revoke then probe stale token, current device ID, Host shutdown, request limits, app permissions, backup path isolation.|Fail closed; no unknown client or inaccessible old credential, no token logged, no leaked profile/test endpoints.|NOT_RUN · ___|
|S04|MUST regardless · AUTO+physical|For each disabled feature WAN/Drive/Recap/advanced/new route, attempt UI/deep link/bridge command/direct HTTP/service startup; check backup data.|Feature inaccessible throughout scoped candidate, no hidden service; code/data preserved and original Windows Stable unchanged. Delta explicit approved.|NOT_RUN · ___|

## Owner quick combined UAT (final, one round)
Các nhóm dưới đây không thay thế matrix. Agent chạy objective/internal tests trước, chỉ giao owner những hành vi vật lý/cảm nhận cần xác minh; owner có thể copy và trả [PASS/FAIL/NOT_RUN] từng nhóm, nêu case lỗi. Nếu FAIL, record build, bước, actual, ảnh/log và triage; không phát hành cho tới fix/retest gate.

- [NOT_RUN] O01 — Windows setup/portable/update/rollback, logo, Stable old untouched (R01–R10).
- [NOT_RUN] O02 — Windows FLAC/ALAC/WAV/other supported, WASAPI Shared/Exclusive/DAC when supported, output format/fallback, audible transition quality (A01–A10).
- [NOT_RUN] O03 — Windows library/playlist/search/metadata/restart, Gallery, 3 modes/mini/lyrics/theme/fullscreen and resize (L01–L09, U01–U12).
- [NOT_RUN] O04 — Honor actual APK install/upgrade and local audio, media notification, lock/unlock, background, output change (D01–D05).
- [NOT_RUN] O05 — Android three modes portrait/landscape, MiniPlayer, waveform, gestures, settings, keyboard, theme and status bar (U03–U12).
- [NOT_RUN] O06 — LAN discovery/QR camera/image/manual/JSON, correct feedback, reconnect immediately and after Host reboot/IP change (N01–N07).
- [NOT_RUN] O07 — Actual 24h reopen using existing credentials / Wi-Fi changed and back, no new code/device (N04–N07,N12).
- [NOT_RUN] O08 — Host playback, remote FLAC/ALAC, seek/next/Host shuffle/autoplay, queue/remote playlist persistence and Windows local independent (N09–N11).
- [NOT_RUN] O09 — Disconnect/forget/revoke and Host offline status (N08,N06,S03).
- [NOT_RUN] O10 — Moments/Adaptive Library only if enabled; save/revisit, exact copy and unavailable state; otherwise feature gates (X01–X08).
- [NOT_RUN] O11 — Listening experience: before/after responsiveness, audio/visual quality, typography/controls, temperature/battery impression; compare actual benchmark data (P01–P06).
- [NOT_RUN] O12 — Final scope check, no loss of data, no unwanted runtime, declared features accessible, disabled ones actually gated, rollback instructions work (R03,R10,S01–S04).

## Initial inventory traceability seed (M00 verify platform scope and add granular cases)
- F01–F03 → A01–A03; F04–F08 → A04/A05/A08/A09,N09/N11; F09–F10 → A07; F11–F12 → A06/D02–D05; F13 → N09.
- L01–L03 → L01/L02; L04 → L02,U01; L05 → N09/N11; L06–L08 → L03/L04; L09–L11 → L04/L05; L12 → L06–L08,R03/R10; L13–L14 → L06,S04; L15 → U01. Add stats/Recap functionality tests if included in stable scope, do not infer PASS from migration alone.
- UI01–03 → U03–05; UI04–06 → A10,U07; UI07 → U11,N09; UI08–UI09 → U06/U08/U09; UI10–UI12 → U10/U11/U12 including language/greeting if approved.
- A01/A02 → A01,A02,A06; A03/A04 → A07; A05/A06 → A07,A10; A07 → S04 or extra codec/converter/DAC tests if formally enabled.
- C01–C06 → N01–N12; C07 → N06,S04 (if approved WAN add separate auth/4G/5G/NAT/transition/privacy tests before release); C08 → D02/D05 & add Windows sleep/wake specific case; C09 → S04 (if approved Drive add OAuth/read/download/offline/token/revoke cases); C10 → A10,N09.
- M01–M02 → R01/R02/R04/R06–R09; M03–M05 → S01–S04,R05; M06 → P01–P06. STG0 issue mapping in master section 8.

## Final verdict (integrator plus owner)
- Total rows: 76 + supplemental IDs from M00. Mandatory/optional scope count: ___; PASS ___ / FAIL ___ / NOT_RUN ___ / BLOCKED ___ / N/A approved ___.
- Severity open Sev0 ___ / Sev1 ___ / Sev2 ___ / Sev3 ___; mandatory FAIL/BLOCKED/NOT_RUN must be 0 to call Stable.
- Benchmarks section 6 gate: ___; actual improvements and regressions: ___.
- Data safety restore/update proof: ___; signing/compliance scope: ___; exceptions/deltas accepted by owner: ___.
- Final artifact SHA unchanged since UAT: ___ (if any new build, mark affected tests NOT_RUN until retest).
- Release decision: [STABLE_GO / LIMITED_PILOT / NO_GO] ___.
- Owner sign-off/date and release authorization: ___.

