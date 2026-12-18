# UNIFIED R19 — Focus Vinyl Spectrum Geometry Report (R19-05)

## 1. Mục tiêu tinh chỉnh
Khắc phục phản hồi của Product Owner về dải phổ ngoài của Focus Vinyl còn thưa và mảnh bằng cách tăng mật độ, độ dày nét và biên độ động nhưng **bảo toàn 100% bố cục vòng cung gốc**, đĩa vinyl, tonearm, vòng tiến trình và vùng chữ/điều khiển.

## 2. Thông số hình học đã cập nhật
1. **`src/renderer/src/utils/audio-telemetry.ts`** (`computeSpectrumRingGeometry('arc', discRadiusPx)`):
   - `baseRadiusPx`: `discRadiusPx + 54` (nằm ngoài đĩa vinyl và vòng tiến trình tròn).
   - `maxExtendPx`: tăng từ `56` lên `84`.
2. **`src/renderer/src/utils/focus-radial-layout.ts`**:
   - `spectrumEnvelopeRadius`: nâng từ `discRadiusPx + 110` lên `discRadiusPx + 138` để dành khoảng hở an toàn cho biên độ đỉnh mới của dải phổ trước nhóm Tiêu đề / Điều khiển / Lời bài hát.
3. **`src/renderer/src/components/NveSpectrumCanvas.tsx`** (`variant === 'arc'`):
   - Số lượng thanh (`barCount`): tăng từ `160` lên `260` (chế độ tiết kiệm pin tăng từ `84` lên `136`).
   - Độ dày nét (`lineWidth`): `2.8` CSS px.
   - Đường cong cảm nhận & làm mượt: `Math.pow(sampled.normalized, 0.80)`, ngưỡng nhiễu `0.025`, attack/release `0.68 / 0.20`.

## 3. Kiểm thử & ảnh trực quan
- `tests/r19-playback-recovery.test.ts` + `tests/nve-imp03-04-integration.test.ts` + `tests/circular-progress.test.ts`: PASS.
- Ảnh trực quan `qa/logs/r19-visual/05-focus-vinyl-dense-spectrum.png` xác nhận dải phổ ngoài dày, đều, tách bạch rõ khỏi vòng tiến trình và cụm chữ/nút điều khiển.
