# DOREMI UX TRACEABILITY — v1.0-draft

> **Bổ sung 02/12/2026.** Cột phạm vi và disposition dưới đây giữ nguyên đề xuất ban đầu. Tra [bảng đối chiếu Phase 7.2](DOREMI_UX_DECISION_TRACEABILITY.md) để xem 40 nhóm nối với bằng chứng audit, quyết định và acceptance. Việc xác minh cấu trúc 144 ID không xác minh hành vi đối thủ, implementation hoặc physical UAT.

02/12/2026 · Phụ lục của DOREMI_UX_MASTER_SPECIFICATION.md.

144 ứng viên nghiên cứu được ánh xạ đúng một lần vào 40 nhóm yêu cầu chính. Có thể liên quan nhiều nhóm khác nhưng chỉ gán owner chính để tránh trùng ticket. MUST/SHOULD/MAY là phạm vi đề xuất; disposition ở cột dưới chỉ là hướng audit, không phải kết quả kiểm tra code. Mọi trạng thái implementation/physical evidence đều UNKNOWN cho tới khi kiểm toán. Các quyết định đã có của chủ dự án (giữ Playlist, tối giản, tonearm overlay) không cần tái tranh luận; roadmap mapping và các behavior mới cần duyệt.

| Nguồn | Số ID |
|---|---:|
| Spotify (SP) | 18 |
| Apple Music (AM) | 26 |
| YouTube Music (YM) | 26 |
| Plexamp (PX) | 26 |
| Roon (RN) | 24 |
| Foobar2000 (FB) | 24 |
| Tổng | 144 |

## Bảng truy vết

| ID nhóm | Tiêu chuẩn hợp nhất | Phạm vi | Hướng xử lý | ID nghiên cứu gốc |
|---|---|---|---|---|
| UX-01 | Core Player độc lập và nguyên tắc sản phẩm | MUST | KEEP / audit | UX-RN-23, UX-FB-01, UX-FB-02 |
| UX-02 | Protected UI và Playlist | MUST | KEEP | UX-AM-11 |
| UX-03 | Information Architecture theo nhu cầu | MUST | IMPROVE nếu cần | UX-AM-01, UX-AM-02, UX-PX-01, UX-RN-01, UX-FB-04 |
| UX-04 | Navigation và khôi phục view state | MUST | IMPROVE / FIX nếu có lỗi | UX-SP-01, UX-SP-02, UX-YM-06 |
| UX-05 | Tách browsing, playback source, transport, output | MUST | Audit / IMPROVE | UX-AM-24, UX-PX-04, UX-RN-12 |
| UX-06 | Onboarding tối giản | SHOULD | Audit / IMPROVE | UX-AM-03 |
| UX-07 | Nhập nhạc incremental không chặn player | MUST | KEEP / IMPROVE | UX-AM-04 |
| UX-08 | Empty state hữu ích | MUST | IMPROVE nếu cần | UX-AM-05 |
| UX-09 | Playback Context theo ý định | MUST | FIX / IMPROVE nếu cần | UX-SP-06, UX-YM-01, UX-YM-07 |
| UX-10 | Manual queue và thứ tự người dùng | MUST | KEEP / FIX nếu sai | UX-SP-07, UX-AM-13, UX-YM-14, UX-PX-19 |
| UX-11 | Shuffle không phá context | MUST | KEEP / FIX nếu sai | UX-SP-08, UX-RN-19 |
| UX-12 | Natural end, Repeat và kết thúc an toàn | MUST | KEEP / FIX nếu sai | UX-YM-26 |
| UX-13 | Session persistence và restore | MUST | KEEP / IMPROVE | UX-AM-14 |
| UX-14 | Async generation, intent và race safety | MUST | FIX / audit | UX-YM-25 |
| UX-15 | Unified Library, source picker, availability | MUST | IMPROVE có kiểm soát | UX-SP-15, UX-AM-23, UX-YM-21, UX-PX-02, UX-PX-03, UX-PX-16 |
| UX-16 | Search ranking, scope, normalization, history | MUST / SHOULD | KEEP / IMPROVE; history tùy audit | UX-SP-03, UX-AM-08, UX-YM-02, UX-YM-03, UX-YM-04, UX-YM-05 |
| UX-17 | Track identity, album, metadata, folder view | MUST | KEEP / FIX nếu sai | UX-AM-06, UX-AM-07, UX-RN-14, UX-RN-16, UX-FB-12 |
| UX-18 | Track info, metadata actions, bảo vệ file | MUST / MAY | KEEP / IMPROVE; batch optional | UX-AM-09, UX-AM-10, UX-RN-15, UX-FB-09, UX-FB-16, UX-FB-17, UX-FB-18 |
| UX-19 | Auto Continue và recommendation không dashboard | MUST / SHOULD | FIX / IMPROVE; feedback tùy audit | UX-SP-09, UX-SP-10, UX-YM-09, UX-YM-10, UX-YM-11, UX-YM-12, UX-YM-13, UX-YM-18, UX-YM-19, UX-PX-17 |
| UX-20 | History, event semantics và privacy | MUST / SHOULD | KEEP / IMPROVE; toggle tùy audit | UX-YM-16, UX-YM-17, UX-YM-20 |
| UX-21 | Smart playlist, radio, lưu queue, saved filters | MAY | DEFER hoặc ADD nếu được duyệt | UX-AM-12, UX-YM-08, UX-YM-15, UX-PX-18, UX-RN-17, UX-RN-18, UX-FB-15 |
| UX-22 | Settings grouping và single state | MUST | IMPROVE | UX-SP-12, UX-AM-17, UX-YM-22, UX-FB-03, UX-FB-05 |
| UX-23 | Setting scope và dependent visibility | MUST | IMPROVE | UX-SP-11, UX-AM-18, UX-YM-23, UX-PX-21 |
| UX-24 | Default/apply/reset và Settings Search | MUST / MAY | KEEP / IMPROVE; search optional | UX-SP-13, UX-AM-19, UX-AM-20, UX-PX-15, UX-PX-20 |
| UX-25 | Context menu nhất quán | MUST | IMPROVE | UX-SP-04 |
| UX-26 | Feedback, undo, error recovery | MUST | IMPROVE / FIX nếu cần | UX-SP-05, UX-SP-16, UX-PX-11, UX-PX-12 |
| UX-27 | Keyboard, DPI, motion, Now Playing, lyrics | MUST | KEEP / FIX / IMPROVE | UX-SP-17, UX-AM-15, UX-AM-16, UX-AM-25, UX-AM-26, UX-PX-23 |
| UX-28 | Host/Client onboarding, pairing, Remote readiness | MUST | KEEP / IMPROVE | UX-PX-05, UX-PX-06, UX-PX-07, UX-PX-08 |
| UX-29 | Transport selection và trạng thái xác thực | MUST | KEEP / IMPROVE | UX-PX-09, UX-PX-10 |
| UX-30 | Power policy thân thiện | MUST | KEEP / IMPROVE | UX-PX-25 |
| UX-31 | Thông tin nguồn, DSP, đầu ra trung thực | MUST | KEEP / IMPROVE; detailed signal path optional | UX-SP-14, UX-AM-21, UX-RN-02, UX-RN-03, UX-RN-04, UX-RN-05 |
| UX-32 | Audio Lab, EQ, ReplayGain, headroom, volume | MUST | KEEP / FIX / audit | UX-AM-22, UX-RN-06, UX-RN-07, UX-RN-08, UX-RN-09, UX-RN-10, UX-RN-11, UX-FB-19, UX-FB-20 |
| UX-33 | Output device và transition semantics | MUST / MAY | Audit; native backend DEFER | UX-PX-22, UX-RN-13 |
| UX-34 | Codec capabilities và Converter isolation | MUST / MAY | KEEP / audit; UI tùy scope | UX-FB-06, UX-FB-07, UX-FB-08, UX-FB-10 |
| UX-35 | Resource isolation, buffer/cache và background | MUST | KEEP / IMPROVE | UX-PX-13, UX-PX-14, UX-PX-24, UX-RN-22, UX-FB-21, UX-FB-22 |
| UX-36 | Hiệu năng thư viện và rendering | MUST | KEEP / IMPROVE theo baseline | UX-FB-13, UX-FB-14 |
| UX-37 | Developer/Release boundary, binary license | MUST | IMPROVE / FIX | UX-SP-18, UX-PX-26, UX-FB-11 |
| UX-38 | Backup, restore, upgrade và relink | MUST | KEEP / FIX / IMPROVE | UX-RN-20, UX-RN-21, UX-FB-24 |
| UX-39 | Kiểm thử packaged Release thật | MUST | Audit / thực thi gate | UX-FB-23 |
| UX-40 | Hợp đồng hành vi đa nền tảng | SHOULD | DEFER implementation ngoài Windows | UX-YM-24, UX-RN-24 |

## Quy tắc audit

Đối chiếu source, runtime, regression và disposition cho UX-01–40 ở bản NỐT sau Final Visual Refinement nằm trong [báo cáo audit kỹ thuật](NOT_FINAL_TECHNICAL_AUDIT.md#đối-chiếu-ux-0140). ID và mapping nghiên cứu trong bảng này tiếp tục là chuẩn.

Mỗi nhóm phải có evidence link (code path + symbol, test ID, screenshot/trace đã redacted hoặc packaged build), trạng thái KEEP/FIX/IMPROVE/ADD/DEFER thực tế, evidence level, owner, phase mapping và next action. Không suy từ bảng này ra số feature còn thiếu. Nếu một nhóm chứa cả tính năng đã có và tính năng optional, tách các dòng audit theo hành vi nhỏ; không triển khai optional chỉ vì nhóm MUST.

Mẫu inventory: `ID | Route/action | Expected | Actual | Code/test evidence | Disposition | Evidence level | Phase/owner | Next action`. Ghi UNKNOWN khi chưa đủ bằng chứng.

## Xác minh tính đầy đủ

Đã kiểm tra bằng script: 40 nhóm, 144 ID duy nhất, đủ dải SP01–18, AM01–26, YM01–26, PX01–26, RN01–24, FB01–24; không trùng, không thiếu. Đây là kiểm tra ánh xạ tài liệu, không phải test sản phẩm.
