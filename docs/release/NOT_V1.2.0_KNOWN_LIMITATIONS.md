# NỐT v1.2.0 — Known Limitations & Scope Disclosures

1. **Chữ ký số Windows (`UNSIGNED_BUILD`):**
   - Bộ cài và file thực thi chưa được ký Authenticode bằng chứng chỉ thương mại (`CSC_IDENTITY_AUTO_DISCOVERY=false`).
   - Windows SmartScreen có thể hiển thị cảnh báo khi cài đặt lần đầu trên máy mới.
   - Cơ chế xác minh cập nhật hiện tại dựa trên **HTTPS GitHub Releases + SHA-512 blockmap/installer hash**; không đồng nhất hash/HTTPS với publisher cryptographic signature.

2. **Khôi phục tải cập nhật (Download Recovery):**
   - Khi mất mạng giữa chừng, app bị đóng hoặc timeout, `electron-updater` thực hiện **retry có giới hạn và khởi động lại phiên tải** nếu cần (không có True Byte-Offset HTTP Resume engine độc lập). Đây là giới hạn thiết kế được Product Owner chấp nhận trong giai đoạn này.

3. **Bit-Perfect & WASAPI Exclusive phần cứng (`NOT_RUN`):**
   - Các kiểm thử tự động xác nhận toàn vẹn pipeline phần mềm, `nrc04/addon.node` và `cargo test`.
   - Kiểm chứng **Bit-Perfect / WASAPI Exclusive trên DAC rời vật lý** và **endurance 60 phút phần cứng** vẫn là `NOT_RUN` trên môi trường build tự động và cần xác nhận tại Physical UAT nếu phần cứng khả dụng.

4. **Host Node v26 vs Electron Runtime (`npm run test`):**
   - `npm run test:electron` (Electron 45.4.1 embedded Node) chạy toàn bộ suite trong `21.65s` (**481 PASS / 0 FAIL / 14 SKIP**).
   - Trên Host Node `v26.13.1`, 6 file E2E spawn Electron (`phase612`, `phase63`, `phase64`, `phase65`, `phase667-fix4-r3`, `phase667-fix4-transition-and-warmup`) chạy chậm hơn (`4.86s–20.58s` mỗi file khi chạy lẻ) và có thể vượt watchdog tổng nếu chạy đồng thời với các suite khác; các file này đều **PASS** khi chạy lẻ hoặc chạy qua `npm run test:electron`.

5. **Tauri Experimental Tests (`14 SKIP`):**
   - 14 test liên quan đến thực nghiệm Tauri CCA sidecar (`tests/nrc14-cca-connect-sidecar.test.ts`, v.v.) vẫn giữ ở trạng thái `SKIP` theo phạm vi Windows Electron production (không đưa Tauri vào bản phát hành Windows).

6. **Live GitHub Delta `v1.1.0 → v1.2.0` / `v1.2.0` Stable Publish:**
   - Bản `1.2.0` chưa được publish lên GitHub Releases (chờ Product Owner nghiệm thu Physical UAT và phê duyệt phát hành Stable). Bằng chứng Live GitHub Delta gần nhất là `v1.2.0-dev.4 → v1.2.0-dev.5` (`95.73%` tiết kiệm) và `v1.2.0-dev.1 → v1.2.0-dev.5` (`95.39%` tiết kiệm).
