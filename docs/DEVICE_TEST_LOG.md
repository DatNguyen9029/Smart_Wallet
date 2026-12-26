# Biên bản Kiểm thử Thiết bị Thật & Cross-platform PWA (Gate 4)

> **Đồng bộ với:** `TEST_PLAN.md` §4 & `DECISION_REGISTER.md` (`D-03`, `S-05`).  
> **Nguyên tắc:** Không ghi `PASS` khi chưa test trực tiếp trên máy thật. Mọi mục chưa có iPhone thật giữ nguyên nhãn **`NEEDS REAL IPHONE VERIFICATION`**.

## 1. Thông tin thiết bị kiểm thử

| Cột | Android Chrome (Máy 1 — tác giả) | Android Chrome (Máy 2 — mượn) | iPhone Safari Tab | iPhone PWA Home Screen | PC Chrome/Edge (`/admin`) |
|---|---|---|---|---|---|
| Model thiết bị | `[Điền]` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `[Điền]` |
| Phiên bản OS | `[Điền]` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `[Điền]` |
| Phiên bản trình duyệt | `[Điền]` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | `[Điền]` |
| MIME ghi âm thực tế | `[vd: audio/wav (từ WAV 16kHz)]` | `[Điền]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |
| Dung lượng TB / clip | `[Điền KB]` | `[Điền KB]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |
| Độ trễ AI TB (s) | `[Điền s]` | `[Điền s]` | `NEEDS REAL IPHONE` | `NEEDS REAL IPHONE` | N/A |

## 2. Kịch bản kiểm thử bắt buộc

| Hạng mục | Android #1 | Android #2 | iPhone Tab | iPhone PWA | PC Admin | Ghi chú / Ảnh minh chứng |
|---|---|---|---|---|---|---|
| Cài đặt PWA / Add to Home Screen & mở standalone | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Xin quyền micro đúng lúc (chỉ khi nhấn Bấm nói) | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Từ chối / thu hồi quyền → hiện hướng dẫn + mở nhập câu chữ | `[ ]` | N/A | `[ ]` | `[ ]` | N/A | |
| Ghi âm 3–7s → WAV 16 kHz → STT → LLM → Draft → Confirm | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Nghe lại bản ghi tạm & nút "Phân tích lại" | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Khóa màn hình / chuyển app giữa lúc ghi → dừng track sạch | `[ ]` | N/A | `[ ]` | `[ ]` | N/A | |
| Mất mạng → lưu nháp IndexedDB (≤24h) → gửi tay giữ `request_id` | `[ ]` | N/A | N/A | `[ ]` | N/A | |
| Giao dịch, Ngân sách 80%/100%, Báo cáo, Xuất CSV mở Excel đúng tiếng Việt | `[ ]` | `[ ]` | `[ ]` | `[ ]` | N/A | |
| Admin CRUD danh mục mặc định, mapping, xem `ai_logs` (không có giao dịch cá nhân) | N/A | N/A | N/A | N/A | `[ ]` | |
| User thường bị chặn `403` trên `/admin` và `/api/admin/*` | N/A | N/A | N/A | N/A | `[x] Verified E2E` | `npm run verify:e2e` |

## 3. Video demo dự phòng trước bảo vệ

- [ ] Quay luồng ghi âm giọng nói → bản nháp → chỉnh sửa ghi chú/danh mục → xác nhận lưu.
- [ ] Quay luồng từ chối nhiều giao dịch (`reject`) và hỏi làm rõ `"đổ 2 lít xăng"` (`clarify`).
- [ ] Quay luồng ngân sách cảnh báo ≥80%/100%, báo cáo và xuất CSV mở trong Excel.
- [ ] Quay luồng `/admin` (kiểm tra `ai_logs` sạch PII, latency `p50`/`p95`, chặn user thường `403`).
