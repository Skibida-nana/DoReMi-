# NRC-01.1 · Hướng dẫn đo vật lý Windows

## 1. Chuẩn bị laptop

- Dùng laptop Windows RAM 8 GB, CPU dòng U/iGPU nếu có. Ghi chính xác thiết bị thử, độ phân giải, tần số quét/DPI, AC hoặc pin, power plan, thiết bị âm thanh đang chọn và Windows default format. Không thay RAM khả dụng bằng memory limit nhân tạo.
- Đặt thư mục giải nén chứa EXE và `resources/app.asar` của **NỐT Windows v1.0.0** trên ổ đĩa cục bộ. Chép `run-physical-benchmark.ps1` và `measure-packaged-idle.ps1` từ `scripts/nrc01/` vào cùng thư mục làm việc. Windows PowerShell có sẵn chạy runner; laptop không cần IDE, Node hay Rust.
- Chuẩn bị một thư mục fixture tổng hợp riêng. Bộ chuẩn 8 file gồm FLAC 16/44.1, 24/96, 24/192, ALAC 16/44.1, 24/96 và WAV 16/44.1, 24/96, 24/192. Có thể tạo bộ file trên máy phát triển bằng [lệnh trong baseline](NRC_01_RESOURCE_BASELINE.md#tái-chạy) rồi chép sang laptop. Chuẩn bị thêm LRC, ảnh nền và nhiều file nhạc tổng hợp có artwork cho lượt UI/library. Ghi SHA-256 và số file của corpus, cùng phiên bản mỗi lần so sánh.
- Đóng các workload nền nếu thuận tiện. Phiên NỐT đang chạy được giữ lại, số process hiện có ghi trong `summary.json`. App đo chạy với profile tạm riêng và tự đóng sau capture. Chỉ import fixture vào cửa sổ chẩn đoán. Giữ script từ nguồn đã xác minh và dùng chính sách PowerShell hiện tại.

## 2. Chạy và xuất evidence

Từ PowerShell, thay `$stableExe` bằng EXE trong thư mục giải nén. Runner kiểm SHA-256 của EXE và ASAR trước khi khởi chạy.

```powershell
$stableExe = 'C:\NRC01\win-unpacked\NỐT.exe'
$evidence = 'C:\NRC01\evidence'
& .\run-physical-benchmark.ps1 -Exe $stableExe -OutputDirectory $evidence -Network WiFi
```

Mặc định đo năm lượt mở cửa sổ với profile mới, lượt cuối lấy mẫu ít nhất 5 phút sau 5 giây settle, thử minimize/restore và ghi thời gian tắt Main. Để lấy cold OS startup proxy, reboot có chủ đích, chạy ngay lệnh trên với `-CacheState RebootColdFirst` trước khi mở NỐT, rồi ghi điều kiện reboot thực tế. Lượt đầu là launch→visible HWND sau reboot. Các lượt sau có cache OS ấm dần nhưng profile vẫn mới. Ghi riêng số đo click→first interactive nếu có phương tiện lấy trace.

Với workload thủ công, runner mở đúng một app chẩn đoán và đợi Enter. Chuẩn bị bài thử trong cửa sổ chẩn đoán, quay lại PowerShell để bắt đầu, rồi thực hiện workload trong cửa sổ đo. Xuất Playback Diagnostics vào thư mục evidence trước khi hết giờ. Mỗi `-Scenario` tạo một thư mục riêng.

```powershell
& .\run-physical-benchmark.ps1 -Exe $stableExe -OutputDirectory $evidence -Scenario local-flac24-dsp-off -Seconds 300 -Network Offline
& .\run-physical-benchmark.ps1 -Exe $stableExe -OutputDirectory $evidence -Scenario local-flac24-dsp-on -Seconds 300 -Network Offline
& .\run-physical-benchmark.ps1 -Exe $stableExe -OutputDirectory $evidence -Scenario long-playback -Seconds 3600 -Network Offline
```

- `environment.json` ghi build, phần cứng, OS và công cụ. Ghi thiết bị output **đang dùng**, format endpoint, DPI và topology theo quan sát trong ghi chú thử nghiệm. Danh sách audio từ WMI chỉ phản ánh thiết bị được cài.
- `process-samples.json` lưu monotonic time, PID, creation time, role, CPU ticks, private bytes, working set và I/O transfer. `summary.json` và `summary.md` tóm tắt. Nếu runner lỗi sau preflight, `error.json` ghi phase và loại lỗi. Console giữ nguyên thông báo trên máy chạy.
- CPU là delta CPU time của cây đang đo chia wall time và số logical CPU. Interval đổi process hoặc gap trên 12 giây được bỏ khỏi số tổng hợp và vẫn có trong raw samples. Private bytes gồm phần commit riêng, working set đọc từng process/role. Activity test và idle baseline chạy riêng để tracing tránh làm lệch số idle.

## 3. Thực hiện các nhóm trong ma trận

| Nhóm | Thao tác trong profile chẩn đoán | Evidence cần giữ |
|---|---|---|
| A · Startup & idle | Chạy idle mặc định một lần sau reboot và lặp khi cache OS đã ấm. Giữ Home trống, cùng display/power plan. | Các bundle runner. Ghi lần reboot, tải nền và điều kiện sampling. |
| B · Local audio | Import fixture, chạy từng format trong [ma trận](NRC_01_BENCHMARK_MATRIX.md). Giữ output/track/visibility cố định cho cặp DSP on/off. Chạy switch và seek riêng, tối thiểu 30 lượt để công bố p95. | Bundle theo workload và [Playback Diagnostics](../diagnostics/PLAYBACK_DIAGNOSTICS.md). Đối chiếu T0→T12, lỗi và tiếng ngắt. |
| C · UI/GPU | Lặp Home, Library, Now Playing, Focus Vinyl với LRC, Glass UI/custom background. Giữ cùng route và asset ở hai lượt A/B. Thử minimize/restore trong lúc phát. | Bundle, ảnh và trace frame time/FPS/GPU engine theo PID nếu công cụ trên máy hỗ trợ. GPU process memory trong bundle là working set của process. |
| D · Library/cache | Dùng corpus tổng hợp trên cùng ổ, giữ file count và hash. Đo import đầu, incremental scan và reopen. Ghi memory sau dừng và sau khoảng settle cố định. | Bundle và trace các mốc service→serialization→IPC→deserialization→renderer state→render khi có. Bench V8 cũ chỉ là phép serialize thô. |
| E · Power/lifecycle | Chạy background/minimized riêng, sleep/resume chủ động trong một lượt đã khai báo, theo dõi audio và thời gian nối lại. Soak liên tục tối đa 60 phút/lượt. Stop Host khi kết thúc. | Bundle, Playback Diagnostics theo từng đoạn, thời điểm sleep/wake, trạng thái blocker. Nếu có công cụ power/wakeups mới ghi watt/energy. |
| F · Connect | Trên hai máy vật lý dùng hai profile chẩn đoán, Host chia sẻ thư mục tổng hợp, Client ghép nối thử. Chạy LAN cùng mạng rồi Remote HTTPS qua hai mạng khác nhau theo cấu hình đã được Owner quản lý. Lặp FLAC/ALAC, switch, seek và rebuffer. | Bundle tách Host/Client, mode/network type, mốc header/byte/playback, số rebuffer, timing và lỗi. Ghi tương quan clock trong ghi chú, tắt Host sau bài thử. |
| G · Audio hardware | Chọn default output, thử tai nghe/loa và USB DAC nếu có, ghi format/rate PCM được thiết bị báo. Đổi hoặc rút/cắm lại thiết bị trong lượt riêng. | Bundle, format endpoint và kết quả nghe/capture. Đo hardware TTFA hoặc bit-perfect cần thiết bị capture/quy trình đối chiếu PCM phù hợp. |

Bật Playback Diagnostics từng đợt ngắn cho switch/seek/transport để respect session cap. Với soak 60 phút, lưu several trace segments cùng timestamp; nếu xuất sau cùng có thể mất sự kiện đầu phiên theo giới hạn của bộ đệm.

## 4. Gửi lại cho Owner Review

Chỉ gửi thư mục evidence, trace chẩn đoán đã kiểm và bảng ghi chú gắn scenario/fixture/AC-battery/output/network. Loại pairing payload, token, URL có credential, private key, hostname cá nhân và tên hoặc đường dẫn nhạc thật. Không gửi profile tạm hay library database. Ghi `NOT_AVAILABLE` nếu thiếu DAC, wattmeter hoặc máy thứ hai, `BLOCKED` nếu thiết bị có nhưng quyền/điều kiện cản trở và `NOT_RUN` nếu chưa chạy. Các phép đo vật lý bắt buộc còn mở dùng `PHYSICAL_UAT_REQUIRED` trong [bảng kết quả](NRC_01_PHYSICAL_BENCHMARK_RESULTS.md).
