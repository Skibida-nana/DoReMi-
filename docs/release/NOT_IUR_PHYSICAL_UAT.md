# NOT_IUR_PHYSICAL_UAT.md — Bộ Kiểm thử Vật lý Tổng hợp (IUR-01 → IUR-15)

> **Lưu ý:** Để kiểm thử Differential Download trên máy thật lần đầu, máy phải cài **bản Bootstrap NỐT có tích hợp IUR** (`v1.x.y-dev.1`), vì các bản `v1.0.0`/`v1.1.0` trước đó chưa có `electron-updater` và `app-update.yml`.

## Hướng dẫn chuẩn bị cho Product Owner
1. Sao lưu dự phòng thư mục `%APPDATA%\Lossless Player` trước khi bắt đầu UAT.
2. Tạo 2 bản release thử nghiệm trên kênh `dev` (ví dụ `1.2.0-dev.1` làm bản cài đặt ban đầu và `1.2.0-dev.2` có sửa nhỏ UI trên GitHub Draft/Pre-release).
3. Cài đặt `NOT-1.2.0-dev.1-x64-setup.exe`.

---

## Checklist Physical UAT Tổng hợp (A → G)

### Nhóm A — Update Discovery
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-A1` | Mở **Cài đặt → Cập nhật**, kiểm tra hiển thị đúng version hiện tại & kênh mặc định `Stable`. | `NOT_RUN` | |
| `UAT-A2` | Chuyển kênh sang `Dev / Internal`, bấm **Kiểm tra cập nhật** → nhận diện đúng `1.2.0-dev.2` từ GitHub Releases. | `NOT_RUN` | |
| `UAT-A3` | Kiểm tra hiển thị **Ghi chú phát hành (Release Notes)** sạch, dễ đọc, không có mã HTML lạ. | `NOT_RUN` | |
| `UAT-A4` | Tắt Internet, bấm **Kiểm tra cập nhật** → báo lỗi ngoại tuyến rõ ràng; khởi động lại app khi offline → không hiện popup lỗi gây phiền. | `NOT_RUN` | |
| `UAT-A5` | Khi đã ở bản mới nhất, bấm **Kiểm tra cập nhật** → trạng thái `Đã là phiên bản mới nhất`. | `NOT_RUN` | |

### Nhóm B — Differential Download
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-B1` | Bấm **Tải bản cập nhật** từ `dev.1` → `dev.2`, quan sát tiến độ %, tốc độ, dung lượng thực tế đã tải nhỏ hơn nhiều so với Full Installer + nhãn `Delta · Tiết kiệm XX%`. | `NOT_RUN` | |
| `UAT-B2` | Kiểm tra cập nhật vượt phiên bản (`dev.1` → `dev.3`) vẫn dùng được Differential Download. | `NOT_RUN` | |

### Nhóm C — Background Download & Recovery
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-C1` | Phát nhạc FLAC/ALAC (Local & Remote) trong lúc tải cập nhật → nhạc không giật, không dừng, app không tự đóng. | `NOT_RUN` | |
| `UAT-C2` | Ngắt Wi-Fi giữa lúc tải → chuyển trạng thái `Tải xuống bị gián đoạn`; bật lại mạng và bấm **Thử tải lại**. | `NOT_RUN` | |
| `UAT-C3` | Bấm **Hủy tải xuống** → giải phóng tác vụ tải sạch sẽ, nhạc vẫn phát bình thường. | `NOT_RUN` | |

### Nhóm D — Safe Installation
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-D1` | Khi tải xong (`Sẵn sàng cài đặt`), kiểm tra NỐT **không** tự thoát khi đang nghe nhạc. | `NOT_RUN` | |
| `UAT-D2` | Bấm **Cài đặt & Khởi động lại** → app đóng sạch (không còn process `NOT.exe` cũ), cài bản mới, tự mở lại với version mới, Taskbar giữ đúng icon NỐT. | `NOT_RUN` | |

### Nhóm E — User Data Preservation
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-E1` | Sau update, kiểm tra nguyên vẹn: Thư viện nhạc, Playlist, Favorites, Lịch sử nghe, Session Restore, Lyrics, Theme/Accent/Background, EQ, Google Drive, Year Recap, Connect Host/Client. | `NOT_RUN` | |

### Nhóm F — Security & Fallback
| ID | Kịch bản kiểm tra | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-F1` | Xóa tạm `%LOCALAPPDATA%\lossless-player-updater\installer.exe` rồi kiểm tra cập nhật → app hiển thị `Cần tải bản đầy đủ` và **không** tự tải cho đến khi bấm **Xác nhận tải bản đầy đủ**. | `NOT_RUN` | |
| `UAT-F2` | Chuyển kênh về `Stable` → không nhận bản `dev`/`beta` và không tự hạ cấp. | `NOT_RUN` | |

### Nhóm G — Protected Features Regression
| ID | Hạng mục bảo vệ | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-G1` | Local & Remote HTTPS Playback, Rust Audio Engine, Focus Vinyl, Orbital Mode, Floating/Mini Player, Lyrics, Spectrum, Theme, Queue, Google Drive, Year Recap, Branding/Taskbar Icon. | `NOT_RUN` | |
