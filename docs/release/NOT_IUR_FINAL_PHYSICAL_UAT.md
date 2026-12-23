# NOT_IUR_FINAL_PHYSICAL_UAT.md — Bộ Kiểm thử Vật lý Tổng hợp Cuối cùng (IUR-R02)

> **Chuẩn bị:** Các bản Dev Pre-release `v1.2.0-dev.1`, `v1.2.0-dev.2`, `v1.2.0-dev.3` đã được tải lên `https://github.com/Skibida-nana/DoReMi-/releases` (kênh `dev`).
> **An toàn dữ liệu:** Sao lưu `%APPDATA%\Lossless Player` trước khi bắt đầu. Bản Windows Stable (`v1.1.0`) không bị ghi đè nếu bạn cài bản UAT vào thư mục riêng hoặc test trên máy/tài khoản kiểm thử.

---

### A — Installation & Bootstrap
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-A1` | Cài Bootstrap [`NOT-1.2.0-dev.1-x64-setup.exe`](../../qa/packaged/iur-r01-uat/bootstrap-a/NOT-1.2.0-dev.1-x64-setup.exe). | `NOT_RUN` | |
| `UAT-A2` | Mở **Cài đặt → Cập nhật**, xác nhận hiển thị `v1.2.0-dev.1` và kênh mặc định `Stable`. | `NOT_RUN` | |
| `UAT-A3` | Xác nhận dữ liệu/bản Stable không bị ảnh hưởng khi chỉ đổi kênh sang `Dev / Internal`. | `NOT_RUN` | |

### B — Live GitHub Delta Update
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-B1` | Trên kênh `Dev / Internal`, bấm **Kiểm tra cập nhật** → nhận diện `v1.2.0-dev.3` (hoặc bản mới nhất trên GitHub) cùng Release Notes sạch. | `NOT_RUN` | |
| `UAT-B2` | Bấm **Tải bản cập nhật** trực tiếp từ GitHub → xác nhận tiến độ %, tốc độ, dung lượng tải nhỏ hơn nhiều so với ~129 MiB Full Installer + nhãn `Delta · Tiết kiệm XX%`. | `NOT_RUN` | |

### C — Background Download
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-C1` | Phát nhạc FLAC/ALAC (Local & Remote HTTPS) trong lúc tải cập nhật, chuyển đổi Now Playing / Focus Vinyl / Orbital → không giật nhạc, không freeze UI. | `NOT_RUN` | |

### D — Update Installation
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-D1` | Tải xong (`Sẵn sàng cài đặt`): app không tự thoát khi đang nghe nhạc. | `NOT_RUN` | |
| `UAT-D2` | Bấm **Cài đặt & Khởi động lại** → đóng sạch process cũ (không trùng instance), cài xong tự mở lại đúng version mới, giữ nguyên icon Taskbar. | `NOT_RUN` | |

### E — Data Preservation
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-E1` | Sau cập nhật, kiểm tra còn nguyên: Library, Playlist, Favorites, Playback History, Session Restore, Theme/Accent/Background, EQ, Google Drive, Year Recap, Connect. | `NOT_RUN` | |

### F — Consecutive Update
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-F1` | (Nếu cài từ `dev.1` → `dev.2` → `dev.3`) Kiểm tra cập nhật lần 2 liên tiếp vẫn tái sử dụng cache `installer.exe` và tải Delta Update (không tải lại Full Installer). | `NOT_RUN` | |

### G — Failure Handling
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-G1` | Ngắt mạng giữa lúc tải → báo `Tải xuống bị gián đoạn`; bật lại mạng và bấm **Thử tải lại**; thử **Hủy tải xuống**. | `NOT_RUN` | |
| `UAT-G2` | Xóa `%LOCALAPPDATA%\lossless-player-updater\installer.exe` rồi kiểm tra cập nhật → báo `Cần tải bản đầy đủ` và **không** tự tải cho đến khi bấm **Xác nhận tải bản đầy đủ**. | `NOT_RUN` | |
| `UAT-G3` | Kiểm tra `%APPDATA%\Lossless Player\update-recovery\` có bản sao khôi phục nếu cần quay lại bản trước. | `NOT_RUN` | |

### H — Final Protected Features
| ID | Kịch bản kiểm tra | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| `UAT-H1` | Kiểm tra nhanh: Local/LAN/Remote Playback, Rust Native Core/WASAPI, Now Playing, Focus Vinyl, Orbital, NỐT Mini, Spectrum/Waveform, Lyrics, Editorial Gallery, Theme/Glass, Google Drive, Year Recap. | `NOT_RUN` | |
