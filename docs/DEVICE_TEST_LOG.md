# Biên bản Kiểm thử Thiết bị Thật & Cross-platform PWA (Gate 4)

> **Đồng bộ với:** `TEST_PLAN.md` §4 & `DECISION_REGISTER.md` (`D-03`, `S-05`).  
> **Nguyên tắc:** Không ghi `PASS` khi chưa test trực tiếp trên máy thật. Mọi mục chưa có iPhone thật giữ nguyên nhãn **`NEEDS REAL IPHONE VERIFICATION`**.

## 1. Thông tin thiết bị kiểm thử

| Cột | Android Chrome (Máy 1 — tác giả) | Android Chrome (Máy 2 — mượn) | iPhone Safari Tab | iPhone PWA Home Screen | PC Chrome/Edge (`/admin`) |
|---|---|---|---|---|---|
| Model thiết bị | `Redmi Note 15 5G` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `Acer Nitro AN515-55` |
| Phiên bản OS | `Xiaomi HyperOS 4.0.9.0` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `Windows 11 Pro (10.0.26300)` |
| Phiên bản trình duyệt | `Chrome 159.0.8154.112` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `Chrome 159.0.8154.113 / Edge 160.0.4443.35` |
| MIME ghi âm thực tế | `audio/wav (WAV 16 kHz mono)` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |
| Dung lượng TB / clip | `~96–224 KB (WAV 16 kHz mono 3–7s; ai_logs chưa lưu byte)` | `[Điền KB]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |
| Độ trễ AI TB (s) | `5,24 s (p50: 4,77 s; p95: 7,80 s; n=41 voice ok trên ai_logs)` | `[Điền s]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |

## 2. Kịch bản kiểm thử bắt buộc

| Hạng mục | Android #1 | Android #2 | iPhone Tab | iPhone PWA | PC Admin | Ghi chú / Ảnh minh chứng |
|---|---|---|---|---|---|---|
| Cài đặt PWA / Add to Home Screen & mở standalone | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Android #1 đã xác nhận sơ bộ cài PWA (xem Ch.4 Bảng 4.6); cần điền model/OS/Chrome, kiểm tra bộ icon PWA mới (`Logo_khong_nen.png`, `icon-maskable-512.png`, `sw.js` `v3`) & chụp ảnh minh chứng. iPhone: `NEEDS REAL IPHONE VERIFICATION`. |
| Xin quyền micro đúng lúc (chỉ khi nhấn Bấm nói) | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Android #1 đã thử sơ bộ cấp quyền & ghi âm câu tiếng Việt (Ch.4 Bảng 4.6); cần test lại bản mới kèm log MIME. |
| Từ chối / thu hồi quyền → hiện hướng dẫn + mở nhập câu chữ | `[ ]` | N/A | `[ ]` | `[ ]` | N/A | Chưa ghi biên bản test trên thiết bị thật. |
| Ghi âm 3–7s → WAV 16 kHz → STT → LLM → Draft → Confirm | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Android #1 đã ghi âm thực tế thành công (phát hiện lỗi thứ trong tuần, đã sửa ở `d0c1a8f`); cần test lại đầy đủ trên nhánh hiện tại. |
| Ghi âm thời gian thực (live caption + sóng âm 16 cột), cảnh báo PCM ồn/clipping, thời lượng WebM & kéo thả file ghi âm (`AudioFileDropzone`) | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Đã tích hợp trên `main (sau PR #15–#18)`; cần kiểm thử thực tế trên Android (cảnh báo mic yếu/ồn/clipping, preview 1 snapshot, fallback nhập chữ, kiểm tra thời lượng WebM server-side). |
| Nghe lại bản ghi tạm & nút "Phân tích lại" | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Khóa màn hình / chuyển app giữa lúc ghi → dừng track sạch | `[ ]` | N/A | `[ ]` | `[ ]` | N/A | |
| Mất mạng → lưu nháp IndexedDB (≤24h) → gửi tay giữ `request_id` | `[ ]` | N/A | N/A | `[ ]` | N/A | |
| Giao dịch, Ngân sách 80%/100%, Báo cáo, Xuất CSV mở Excel đúng tiếng Việt | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Đã nâng cấp `CsvExportSheet` (chế độ `report`/`raw`, dấu `,`/`;`); cần mở kiểm tra trực tiếp bằng Excel. |
| Chọn icon danh mục (34 icon) & kéo thả sắp xếp thứ tự danh mục (`SortableCategoryList`) + Xuất CSV mới | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | Đã tích hợp trên `main (sau PR #15–#18)`; cần test sau khi chạy migration `0005`. |
| Admin CRUD danh mục mặc định, mapping, xem `ai_logs` (không có giao dịch cá nhân) | N/A | N/A | N/A | N/A | `[ ]` | Giao diện đã bổ sung chọn icon danh mục mặc định; cần kiểm thử trực tiếp trên PC Admin. |
| User thường bị chặn `403` trên `/admin` và `/api/admin/*` | N/A | N/A | N/A | N/A | `[x] Verified E2E` | `npm run verify:e2e` (đã pass trên `main` / Production; cần chạy lại sau khi deploy bản dọn Gate 4). |

## 3. Video demo dự phòng trước bảo vệ

- [x] Quay luồng ghi âm giọng nói → bản nháp → chỉnh sửa ghi chú/danh mục → xác nhận lưu.
- [x] Quay luồng từ chối nhiều giao dịch (`reject`) và hỏi làm rõ `"đổ 2 lít xăng"` (`clarify`).
- [ ] Quay luồng ngân sách cảnh báo ≥80%/100%, báo cáo và xuất CSV mở trong Excel.
- [ ] Quay luồng `/admin` (kiểm tra `ai_logs` sạch PII, latency `p50`/`p95`, chặn user thường `403`).
