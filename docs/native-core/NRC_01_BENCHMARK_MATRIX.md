# NRC-01 · Ma trận benchmark Windows

**Đọc theo cột độ phủ.** Lab packet/decoder, media readiness, media clock, window lifecycle và physical output là các phép đo riêng. [Số đo thực tế](NRC_01_RESOURCE_BASELINE.md)

| ID | Kịch bản | Độ phủ NRC-01 / phần cần đo thêm |
|---|---|---|
| BENCH-01 | Cold startup | Fresh profile startup proxy. `PHYSICAL_UAT_REQUIRED` cho reboot/cold file cache và first-interactive. |
| BENCH-02 | Warm startup | Lặp packaged window startup, mỗi lần fresh profile, cache OS có thể warm. Cùng profile warm/first-interactive là ca khác. |
| BENCH-03 | Idle 5 phút | Packaged process tree, 5 phút Home trống trong isolated diagnostic profile. Theo dõi CPU/role, private bytes, working set theo role, I/O và growth. |
| BENCH-04 | Local FLAC 16/44.1 | Packaged canplay và parity fixture. Cần active playback CPU/RAM/rebuffer và physical TTFA. |
| BENCH-05 | Local FLAC 24/96 | Packaged canplay và parity fixture. Cần continuity và endpoint. |
| BENCH-06 | Local FLAC 24/192 | Packaged canplay. Cần continuity/endpoint và parity của fixture riêng. |
| BENCH-07 | ALAC playback | Packaged canplay 16/44.1 và 24/96, audited PCM parity, remote first-PCM microbench. Cần steady-state audio/device capture. |
| BENCH-08 | WAV playback | Packaged canplay và Range parity. Cần output/cold/warm active playback sweep. |
| BENCH-09 | DSP disabled | Unity-bypass regression. `NOT_RUN` paired running CPU/power with DSP off. |
| BENCH-10 | DSP enabled | Enabled graph regression. `NOT_RUN` paired CPU/power with matched track/EQ/visibility. |
| BENCH-11 | Focus Vinyl | Electron regression và visual driver fresh có Focus Vinyl đang phát fixture. `NOT_RUN` GPU/frame-time capture với app fullscreen/battery. |
| BENCH-12 | Lyrics rendering | Electron FIX4-R3 tests và visual fixture LRC đa dòng. `NOT_RUN` timeline/render costs cho bộ lời đa dòng và DPI vật lý. |
| BENCH-13 | Glass UI / custom background | Visual driver fresh và working set snapshot theo process. `NOT_RUN` GPU engine %, present jitter và A/B có kiểm soát. |
| BENCH-14 | Rapid switching | Existing playback/Connect regression và grouped transport lab. `PHYSICAL_UAT_REQUIRED` cho T0→T12 p50/p95 và TTFA hardware. |
| BENCH-15 | Repeated seek | Regression/cache preemption và range lab. Cần UI intent→target clock advancing 30+ lần và capture endpoint. |
| BENCH-16 | Large library scan | Synthetic Library service/DB/search benchmark. Cần corpus file thật lớn hơn, artwork mix và CPU/I/O capture. |
| BENCH-17 | Artwork-heavy library | Existing synthetic thumbnail/cache evidence và visual lịch sử. `PHYSICAL_UAT_REQUIRED` với cold/warm artwork corpus và texture churn. |
| BENCH-18 | LAN playback | Packaged pinned loopback probe, local/LAN Search và controlled transfer benchmark. Cần hai máy/real LAN, record RTT/loss. |
| BENCH-19 | Remote HTTPS playback | Verified original bytes và local CA-verified TLS lab. Cần public gateway giữa hai mạng và thiết bị. |
| BENCH-20 | Background playback | Lifecycle tests, `NOT_RUN` playing/minimized CPU, power và continuity trace. |
| BENCH-21 | Minimize / Restore | Packaged idle window state observed. Cần playback continuity, Vinyl resume và compositor counters. |
| BENCH-22 | Sleep / Resume | Simulated lifecycle in Connect. `PHYSICAL_UAT_REQUIRED` sleep, wake, reconnect và audio state. |
| BENCH-23 | Long playback soak | Short transport soak lab. `PHYSICAL_UAT_REQUIRED` 30 phút/2 giờ/8 giờ active playback, xrun, growth và reclaim. |
| BENCH-24 | Shutdown | Graceful exit observation + regression and extended smoke cleanup. Cần ETW hoặc OS lifecycle counters cho child/handle cleanup trong workload thực. |
| BENCH-25 | Host resource usage | Controlled loopback benchmark và packaged Host sampling availability. Cần Host/Client tách riêng trên hai máy, remote Tailscale riêng. |

### Protocol tái đo

1. Giữ SHA của cùng artifact/fixture, ghi Windows build, CPU, RAM, GPU, storage, endpoint/mix format, power mode (AC/battery), màn hình/refresh/DPI, network topology và tải nền. Dùng synthetic profiles. Giữ renderer visibility đồng nhất giữa các lượt A/B.
2. Cold OS startup lấy lượt đầu sau controlled reboot. Startup proxy hiện có lấy launch → visible HWND qua polling 50 ms. Thêm mốc renderer first-interactive nếu cần. Warm lặp trong cùng điều kiện và ghi rõ dùng fresh hay persisted profile.
3. Đo đủ ≥30 mẫu mỗi điều kiện khi đánh giá p95, lưu distribution, min/median/p95/max, switch count và failures. Đo T0 intent → T12 media clock tiến cho software; seek từ command với target đến clock tiến tại target; dùng loopback/endpoint capture cho TTFA hardware. Phân biệt decode first PCM, transfer TTFB, `playing` và first non-silent physical signal.
4. Lấy CPU wall-time normalized theo số logical CPUs, process tree qua PID/role; dùng private bytes cho commit demand, working set từng role, private working set thật nếu counter có. JS heap/external/ArrayBuffer và Chrome native buffer là các phép đo riêng. WMI byte transfer chứa I/O ngoài disk vật lý; dùng WPR/ETW để suy ra file/disk I/O và attribution.
5. Lấy GPU engines theo PID/engine class, DWM/Chromium frame timeline và dropped frames. Lấy WPR wakeups/CPU scheduling/battery estimate nếu có; lưu runtime, temp files, cleanup, cache before/after, and playback position/rebuffer/xrun. Gắn WPR markers cho import, seek, switch và playback end.
6. Lặp cùng bộ track cho no-DSP/DSP, Focus Vinyl/lyrics/Glass, background, LAN/HTTPS và keep-awake. Giữ data revision và auth trong các bài mạng; không dùng fixture simulated sleep để xác nhận Windows sleep.
