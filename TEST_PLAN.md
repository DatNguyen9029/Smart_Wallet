# TEST_PLAN.md — Kế hoạch Kiểm thử Hệ thống & Giao thức Đánh giá AI

> **Tên đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Đồng bộ với:** `AGENTS.md`, `DECISION_REGISTER.md`, `SPEC.md`, `IMPLEMENTATION_ROADMAP.md` (Cập nhật tiến độ: **01/01/2027** — `INV-11` PASS: 27/27 test files, 131/131 unit tests, 27/27 `§2`, 0 lỗi `lint`/`typecheck`/`build`)  
> **Nguyên tắc:** Không báo cáo *Pass* khi chưa chạy thực tế; không loại mẫu lỗi kỹ thuật khỏi bảng kết quả chính; mọi hạn chế phần cứng (đặc biệt thiết bị iPhone thật) phải ghi nhận trung thực.

---

## 1. Phạm vi và Tầng kiểm thử

Kế hoạch kiểm thử gồm 4 trụ cột:
1. **Unit & Integration Tests:** Kiểm tra tuyệt đối tính đúng đắn của bộ quy tắc xác định (tiền/từ lóng, ngày VN, mapping, Zod, ngân sách, CSV, idempotency, validate audio).
2. **Security & Privacy Tests:** Kiểm tra RLS chéo tài khoản, chặn quyền admin (`403`), rò rỉ khóa bí mật, độ sạch của `ai_logs` và thời hạn signed URL.
3. **Cross-platform Device & PWA Matrix:** Kiểm thử trên thiết bị thật (Android Chrome, iOS Safari tab & Home Screen PWA, PC Admin).
4. **AI Evaluation Protocol (Thực nghiệm Luận văn):** Đánh giá tách tầng STT (RQ1), Trích xuất & Ablation B0–B3 (RQ2), Đầu-cuối 4 nhóm và Khảo sát người dùng AB/BA (RQ3) trên bộ **100 clip** (+ 50 câu biên + OOS).

### 1.1. Cổng xác minh bắt buộc trước khi kết luận hoàn thành (`INV-11`)
Trước khi kết luận xong bất kỳ task hoặc phase mã nguồn nào, lập trình viên và AI agent **bắt buộc** thực hiện đủ 4 bước sau theo đúng thứ tự:
1. Chạy **`lint`** (và `typecheck` nếu tách riêng) — đảm bảo 0 lỗi cú pháp/quy chuẩn/kiểu dữ liệu.
2. Chạy **`unit test`** — đảm bảo toàn bộ test pass, không bỏ qua (`skip`) test lỗi.
3. Chạy **`build`** (`next build`) — đảm bảo đóng gói production thành công, không lỗi SSR/Client boundary.
4. **Tự đọc kỹ toàn bộ log lỗi và cảnh báo (`stdout`/`stderr`)** từ các lệnh trên (và log runtime khi kiểm thử API/UI); sửa dứt điểm mọi lỗi trước khi báo hoàn thành. Nếu môi trường không cho phép chạy bước nào, phải ghi rõ chưa xác minh thay vì kết luận xong.

---

## 2. Unit & Integration Test Cases (Bắt buộc tự động hóa)

### 2.1. Chuẩn hóa số tiền & từ lóng (`money-normalizer.test.ts`)
- [x] Số viết bằng chữ & đơn vị chuẩn: `"bốn lăm ngàn"` → `45000`, `"45k"` → `45000`, `"1 triệu rưỡi"` → `1500000`, `"hai trăm năm mươi nghìn"` → `250000`, `"120.000đ"` → `120000`. *(PASS — `money-normalizer.test.ts`, `dev-and-edge-regression.test.ts`.)*
- [x] Từ lóng có ngữ cảnh rõ theo `LEXICON_VERSION`: `"2 xị"` → `200000`, `"50 cành"` → `50000`, `"1 củ"` → `1000000`. *(PASS — `money-normalizer.test.ts`.)*
- [x] Từ lóng mơ hồ / trùng đơn vị vật lý: `"đổ 2 lít xăng"`, `"mua 2 chai nước"` → **không đoán thành 200.000đ / 2.000.000đ**, trả `outcome = 'clarify'`, `reason_code = 'AMBIGUOUS_SLANG'`. *(PASS — `money-normalizer.test.ts`, `pipeline-rules.test.ts`.)*
- [x] Giá trị không hợp lệ (`0`, số âm, số thực không chuẩn) → bị chặn (`INV-02`). *(`0`/miễn phí được test trong `money-normalizer.test.ts`; số âm/số thực bị chặn bởi Zod `int().positive()` và DB `CHECK (amount_vnd > 0)`.)*
- [x] Ngoài ngưỡng tham chiếu (`< 1.000` hoặc `> 10.000.000` VND, vd `500đ` hoặc `15.000.000đ`) → giữ nguyên giá trị, đính kèm cảnh báo `AMOUNT_OUT_OF_REFERENCE_RANGE`, không âm thầm xóa. *(PASS — `money-normalizer.test.ts`.)*

### 2.2. Chuẩn hóa thời gian (`date-normalizer.test.ts`)
- [x] Quy đổi xác định theo `Asia/Ho_Chi_Minh` (kể cả sát mốc 00:00 giờ VN / 17:00 UTC): `"hôm nay"`, `"sáng nay"`, `"hôm qua"`, `"hôm kia"` trả đúng `YYYY-MM-DD` và `date_status = 'exact'`. *(PASS — đã test thêm thứ trong tuần tiếng Việt và cụm `"mới đóng"`/`"vừa mua"`.)*
- [x] Cụm mơ hồ (`"tuần rồi"`, `"tháng trước"`, `"hôm bữa"`) → trả `transaction_date = null`, `date_status = 'unknown'`, không tự suy đoán ngày cụ thể (`INV-03`). *(PASS — `date-normalizer.test.ts`, `dev-and-edge-regression.test.ts`.)*
- [x] Ngày tương lai (`"ngày mai"`, ngày > hôm nay theo giờ VN) → bị chặn với mã `FUTURE_DATE_BLOCKED`. *(PASS — `date-normalizer.test.ts`, `pipeline-rules.test.ts`.)*

### 2.3. Lược đồ Zod, Mapping & Kiểm soát `extract / clarify / reject`
- [x] JSON sai kiểu / thiếu khóa bắt buộc / vượt enum → Zod từ chối; kích hoạt retry tối đa 1 lần; lỗi sau retry trả `SCHEMA_VALIDATION_FAILED` và ghi nhóm `(d)`. *(PASS — `pipeline-rules.test.ts`, `errors.test.ts`, `src/lib/ai/__tests__/cloudflare-providers.test.ts`: retry thành công khi lần đầu sai lược đồ, dừng sau 1 retry khi sai liên tiếp, trả `502 SCHEMA_VALIDATION_FAILED` và ghi `d_tech_error` sạch transcript.)*
- [x] Danh mục ngoài whitelist → không chấp nhận trực tiếp, chuyển đối chiếu mapping hoặc fallback an toàn. *(PASS — `category-mapper.test.ts`.)*
- [x] Ưu tiên `merchant > keyword`: câu chứa cả merchant lẫn keyword xung đột → chọn `merchant`, ghi `category_source = 'merchant_mapping'`. *(PASS — `category-mapper.test.ts`.)*
- [x] Ranh giới từ tiếng Việt: từ khóa `"xe"` **không** khớp vào `"xem phim"`; từ khóa `"ăn"` **không** khớp vào `"khăn giấy"`. *(PASS — `category-mapper.test.ts`, kèm cụm ghép dài hơn `"nồi cơm điện" > "cơm"`.)*
- [x] Xung đột mapping cùng độ ưu tiên trỏ 2 danh mục khác nhau → gắn `mapping_conflict = true` kèm danh sách lựa chọn; không tự chọn ngẫu nhiên. *(PASS — `category-mapper.test.ts`.)*
- [x] Mapping tuyệt đối không làm thay đổi `amount_vnd`, `transaction_date`, `transaction_type`. *(PASS — thiết kế hàm thuần `resolveCategory()` chỉ trả `categoryId`/`categorySource`, kiểm chứng trong `category-mapper.test.ts` & `pipeline-rules.test.ts`.)*
- [x] Nhiều giao dịch trong một câu (`"Sáng ăn phở 45k, chiều uống cà phê 30k"`) → `outcome = 'reject'`, `reason_code = 'MULTIPLE_TRANSACTIONS'`. *(PASS — `pipeline-rules.test.ts`.)*
- [x] Thiếu số tiền (`"Hôm nay đi ăn phở"`) → `outcome = 'clarify'`, `reason_code = 'MISSING_AMOUNT'`. *(PASS — `pipeline-rules.test.ts`, `money-normalizer.test.ts`, `dev-and-edge-regression.test.ts`.)*

### 2.4. Nghiệp vụ Ngân sách, CSV & Idempotency
- [x] Ngân sách tháng chỉ cộng giao dịch `expense`, đã xác nhận, `date_status = 'exact'`; giao dịch `date_status = 'unknown'` và `income` **không** làm tăng mức chi tiêu ngân sách. *(PASS — `budget-calculator.test.ts`.)*
- [x] Ngưỡng cảnh báo: `79.9%` → `ok`, `80.0%` → `warning_80`, `100.0%` → `exceeded_100`. *(PASS — `budget-calculator.test.ts`.)*
- [x] Xuất CSV: kiểm tra 3 byte đầu là UTF-8 BOM (`EF BB BF`); ghi chú bắt đầu bằng `=SUM(A1)`, `+1+1`, `-10`, `@cmd` được escape an toàn chống formula injection (`D-14`). *(PASS — `csv-exporter.test.ts` 6 tests, bao gồm cả khoảng trắng đầu dòng, chế độ `report`/`raw` và dấu phân cách `,`/`;`.)*
- [x] Idempotency (`INV-04`): gọi `POST /api/transactions/confirm` 2 lần liên tiếp (hoặc song song) cùng `(user_id, request_id)` → chỉ tồn tại **đúng 1 bản ghi** trong `transactions`, không phát sinh lỗi vỡ UI khi retry sau timeout. *(PASS trên `main`/Production qua `verify-api-e2e.mjs`: lần 1 `201`, lần 2 `200 replay=true`; người dùng xác nhận đã chạy lại `verify:e2e` sau migration `0005` ngày 27/12/2026.)*

### 2.5. Kiểm tra Audio & Xử lý lỗi hạ tầng
- [x] File rỗng (0 byte) → `400 AUDIO_EMPTY`. *(PASS — `audio-validator.test.ts`, `errors.test.ts`.)*
- [x] File vượt 2 MB → `413 AUDIO_TOO_LARGE`. *(PASS — `audio-validator.test.ts`, `errors.test.ts`.)*
- [x] File đổi đuôi giả mạo (ví dụ `.txt` đổi thành `.webm` kèm header `audio/webm`) → kiểm tra magic bytes phát hiện và trả `400 INVALID_AUDIO_MIME`. *(PASS — `audio-validator.test.ts` & `verify-api-e2e.mjs`.)*
- [x] Mô phỏng Cloudflare trả `429` / mã `3036` → API trả `503 PROVIDER_QUOTA_EXCEEDED`, UI hiển thị thông báo rõ và mở ô nhập câu chữ/nhập tay, không tự đổi provider. *(PASS — `src/lib/ai/__tests__/cloudflare-providers.test.ts` mock HTTP `429` LLM, mã `3036` STT và mã `3036` ở lần retry của LLM (dừng ở lần gọi thứ 2, không gọi lần 3); `src/app/api/ai/parse-voice/__tests__/route.test.ts` kiểm contract `503 PROVIDER_QUOTA_EXCEEDED` qua Route Handler; `errors.test.ts` kiểm contract `503`; luồng UI mở ô nhập câu chữ cài tại `VoiceExpenseWorkbench.tsx`.)*
- [x] File WAV: đọc thời lượng thật từ header RIFF/WAVE phía server, không tin `client_duration_ms`; từ chối WAV thật < 0,8s hoặc > 10s kể cả khi client khai hợp lệ. *(PASS — `audio-validator.test.ts`, `audio-processor.test.ts`.)*
- [x] Phân tích chất lượng bản ghi phía client: phát hiện quá nhỏ, nền ồn cao so với giọng (`isTooNoisy`), bão hòa biên độ (`isClipped`); bỏ khuếch đại khi quá ồn; không kết luận khi không giải mã được audio. *(PASS — `audio-processor.test.ts`. Chưa kiểm thử trên thiết bị thật trong môi trường ồn.)*
- [x] Đọc thời lượng thật phía server từ container MP4 (`mvhd`/`mehd`), OGG (granule Opus/Vorbis), WebM (`Info/Duration`; nếu thiếu thì quét `Cluster/Timecode/SimpleBlock` + `BlockGroup/BlockDuration` để ước lượng theo block cuối, chịu được Segment/Cluster kích thước vô hạn); ưu tiên thời lượng server thay vì `client_duration_ms`, chỉ fallback client khi không đọc được metadata/block. *(PASS — `audio-duration.test.ts`; `src/app/api/ai/parse-voice/__tests__/route.test.ts` kiểm tích hợp Route Handler: WebM thiếu `Duration` ước lượng 80 ms khai 3000 ms bị từ chối `400 AUDIO_DURATION_INVALID` và không gọi AI; WebM ước lượng 3,5 s khai 500 ms được chấp nhận, chuyển `audio/webm` vào pipeline.)*

*(Bộ test hiện hành cập nhật 01/01/2027: **27/27** ca `§2` PASS; gồm `phonetic-restorer.test.ts` (5 tests cho `"Ý bạn là: ..."`, bảo toàn phương ngữ Bắc - Trung - Nam & Hallucination Guard `INV-02`), `cloudflare-providers.test.ts` (7 tests), `pipeline-rules.test.ts` (11 tests), `category-mapper.test.ts` (7 tests cho xăng dầu/`xăng đan` & xung đột liên tầng), `money-normalizer.test.ts` (7 tests), `date-normalizer.test.ts` (7 tests), `audio-processor.test.ts` (10 tests cho khử DC, khuếch đại có trần `isTooNoisy && peak < 0.25` & cắt im lặng `[850ms, 9950ms]`), `live-speech-preview.test.ts` (5 tests tắt SpeechRecognition trên mobile), `audio-duration.test.ts` (9 tests), `src/app/api/ai/parse-voice/__tests__/route.test.ts` (4 tests); tổng cộng `npm run test` đạt `27/27` test files, `131/131` tests PASS.)*

---

## 3. Kiểm thử Bảo mật & Quyền riêng tư (Bắt buộc trước Gate 4)

| Mã | Kịch bản kiểm thử | Kết quả mong đợi | Trạng thái (26/12/2026) |
|---|---|---|---|
| `SEC-01` | User A thử đọc/sửa/xóa `transactions`, `budgets`, `categories` cá nhân của User B qua API và trực tiếp qua Supabase client với JWT của User A | Bị RLS chặn hoàn toàn (0 dòng trả về / lỗi phân quyền). | `PASS (main)` — `verify:security` (19/19) |
| `SEC-02` | User A gửi request tới `POST /api/transactions/confirm` kèm `user_id` giả mạo của User B trong body | Server bỏ qua `user_id` client, gán `user_id` từ phiên JWT của User A (hoặc từ chối). | `PASS (main)` — `verify:security` |
| `SEC-03` | Tài khoản thường (không có `role = 'admin'` trong `user_roles`) truy cập `/admin` và gọi trực tiếp `GET/POST /api/admin/*` | Mọi endpoint trả `403 FORBIDDEN`; trang `/admin` chặn phía server. | `PASS (main / Production)` — `verify:e2e` |
| `SEC-04` | Tài khoản Admin thử truy vấn bảng `transactions` của User A | Bị chặn (Admin không mặc định có quyền xem giao dịch cá nhân). | `PASS (main)` — `verify:security` |
| `SEC-05` | Quét toàn bộ client bundle sau `next build` (`.next/static`) | Không chứa `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. | `PASS (main)` — `0` khóa lộ |
| `SEC-06` | Kiểm tra tất cả bản ghi trong `ai_logs` và log server sau một phiên chạy thử | Không chứa chuỗi audio base64, không chứa transcript gốc, không chứa email/SĐT, không chứa signed URL. | `PASS (main)` — `verify:security` (19/19) |
| `SEC-07` | Kiểm tra signed URL của bucket `app-audio` / `research-audio` | Thời hạn ≤ 5 phút; truy cập sau khi hết hạn trả lỗi `400/403`; file không truy cập công khai được nếu thiếu chữ ký. | `PASS (main)` — `verify:security` (`public = false`) |

*(Cập nhật 27/12/2026: Người dùng xác nhận đã chạy migration `0005_category_icons_and_order.sql` và chạy lại `npm run verify:security`, `npm run verify:e2e`.)*

---

## 4. Ma trận Kiểm thử Thiết bị Thật & Cross-platform PWA

> **Trạng thái phần cứng hiện tại (`D-03`):** Tác giả đã có thiết bị Android thật để test xuyên suốt; **chưa có iPhone cá nhân**. Mọi ca kiểm thử iOS mang trạng thái **`NEEDS REAL IPHONE VERIFICATION`** cho tới khi mượn được iPhone thật chạy đủ kịch bản và ghi biên bản.

| Hạng mục test | Android Chrome (Máy 1 — tác giả) | Android Chrome (Máy 2 — mượn) | iPhone Safari Tab (`NEEDS REAL IPHONE`) | iPhone PWA Home Screen (`NEEDS REAL IPHONE`) | PC Chrome/Edge (`/admin`) |
|---|---|---|---|---|---|
| Cài đặt PWA / Add to Home Screen + icon + hiển thị standalone | Bắt buộc | Bắt buộc | Hướng dẫn A2HS hiển thị đúng | Mở chế độ standalone không lỗi layout | N/A |
| Cấp quyền microphone lần đầu (chỉ hỏi khi bấm ghi âm) | Bắt buộc | Bắt buộc | Bắt buộc | Bắt buộc | N/A |
| Từ chối / Thu hồi quyền micro → hiện hướng dẫn + mở nhập câu chữ | Bắt buộc | N/A | Bắt buộc | Bắt buộc | N/A |
| `MediaRecorder.isTypeSupported()` & ghi nhận MIME thực tế của Blob | Bắt buộc (ghi rõ MIME) | Bắt buộc | Bắt buộc (ghi rõ MIME, dự kiến `audio/mp4`) | Bắt buộc | N/A |
| Ghi âm 3–7s → upload HTTPS → STT Whisper → LLM → Draft → Confirm | Bắt buộc | Bắt buộc | Bắt buộc | Bắt buộc | N/A |
| Chuyển app / khóa màn hình / đóng và mở lại PWA giữa lúc ghi | Bắt buộc | N/A | Bắt buộc | Bắt buộc (dừng track sạch, không treo micro) | N/A |
| Mất mạng hoàn toàn → giữ bản nháp IndexedDB (≤ 24h) → có mạng gửi thủ công giữ `request_id` | Bắt buộc | N/A | N/A | Bắt buộc | N/A |
| Màn hình nhỏ (360–390px) không vỡ layout / không che nút Xác nhận | Bắt buộc | Bắt buộc | Bắt buộc | Bắt buộc | Desktop ≥ 1280px |
| Trang Admin CRUD danh mục mặc định, phân quyền, xem `ai_logs` | N/A | N/A | N/A | N/A | Bắt buộc |

**Thông tin bắt buộc ghi trong biên bản test thiết bị:** Tên thiết bị/model, phiên bản OS, phiên bản trình duyệt, chế độ chạy (Tab / Standalone PWA), MIME thực tế từ `Blob.type`, kích thước trung bình (KB), độ trễ p50/p95 và ảnh chụp màn hình/log lỗi nếu có.

---

## 5. Giao thức Đánh giá AI bằng Số liệu Thực tế (Gate 5)

### 5.1. Cấu trúc bộ dữ liệu đã chốt (`D-11`)

| Tập dữ liệu | Quy mô | Phân bố & Nguyên tắc | Mục đích sử dụng |
|---|---|---|---|
| **Tập giọng nói chính (100 clip)** | **100 clip** (3–7 giây/clip), mục tiêu **10 người × 10 clip** | Mỗi người: **4 câu rõ ràng, 3 câu tự nhiên, 3 câu khó**. Chia **speaker-disjoint**: **5 người / 50 clip Dev** và **5 người / 50 clip Test** (20 rõ, 15 tự nhiên, 15 khó — trong đó ~5–6 câu khó có `expected_action = 'clarify'`). Ngân hàng câu của Dev và Test tách biệt (kiểm tra trùng lặp 4-gram/Jaccard). | Tập Dev dùng tinh chỉnh (Tuần 4); Tập Test **giữ kín & chạy đúng 1 lần** tại Gate 5. |
| **Tập văn bản biên (Edge Cases)** | **50 câu văn bản** tự tạo | Tập trung vào số tiền bằng chữ khó, từ lóng dễ nhầm ngữ cảnh, ngày tương đối/mơ hồ/tương lai, xung đột mapping. | Kiểm thử bổ sung cho tầng trích xuất & chuẩn hóa — **báo cáo riêng**, không gộp vào 50 clip test. |
| **Tập Ngoài phạm vi (OOS)** | **15–20 câu** (giọng nói hoặc văn bản) | Câu chứa 2+ giao dịch trong một câu hoặc câu trò chuyện không phải giao dịch. | Kiểm thử tỷ lệ từ chối đúng (`expected_action = 'reject'`) — **báo cáo riêng**. |

*(Nếu thực tế số tình nguyện viên khác 10 người, vẫn giữ cứng nguyên tắc speaker-disjoint, điều chỉnh minh bạch số clip/người hoặc giảm cỡ mẫu có giải trình, tuyệt đối không tạo dữ liệu giả hay trộn người nói giữa Dev và Test.)*

### 5.2. Chuẩn gán nhãn vàng & Độ tin cậy nhãn
- Nhãn vàng gồm: `gold_transcript` (đối chiếu thủ công với audio, **không** dùng output model làm nhãn), `transaction_type`, `amount_vnd`, `category`, `transaction_date`, `date_status` (`exact | unknown`), `note`, `expected_action` (`extract | clarify | reject`).
- Có tài liệu **Hướng dẫn gán nhãn** khóa trước khi gán.
- Độ tin cậy nhãn: nếu có người thứ 2 → kiểm tra chéo 20–30% mẫu (inter-annotator agreement); nếu chỉ có 1 người gán → gán lại 30% mẫu phân tầng sau ít nhất **7 ngày** để tính **intra-annotator agreement** và ghi rõ hạn chế trong báo cáo.

### 5.3. Bảng chỉ số đo lường theo từng câu hỏi nghiên cứu

| Tầng / RQ | Dữ liệu chạy | Chỉ số báo cáo chính thức | Quy tắc trung thực bắt buộc |
|---|---|---|---|
| **RQ1 — Tầng STT** | 50 clip tập Test | **WER** (trên âm tiết tiếng Việt), **CER** (sau chuẩn hóa chính tả: chữ thường, bỏ dấu câu, gộp khoảng trắng), **Amount Accuracy / Exact-match** sau chuẩn hóa giá trị tiền. | **Không** quy đổi số tiền sang chữ số trước khi tính WER/CER; chuẩn hóa giá trị tiền chỉ áp dụng khi chấm trường số tiền. |
| **RQ2 — Tầng Trích xuất** | 50 `gold_transcript` tập Test (chính); 50 câu biên & OOS (báo cáo riêng) | Tiền & Ngày (`exact`/`unknown`): **Accuracy / Exact-match**. Loại & Danh mục: **Precision, Recall, Macro-F1, Confusion Matrix**. Ghi chú: đánh giá riêng (thang mức độ/định tính, không dùng F1). Hành vi làm rõ: `safe-clarification`, `false-extraction`, `false-clarification`. | Tách riêng nhóm `extract` và `clarify`; không gộp kết quả 50 câu biên/OOS vào 50 mẫu chính. |
| **RQ2 — Thí nghiệm Ablation** | Cùng 50 `gold_transcript` tập Test, cùng model/tham số | So sánh 4 điều kiện: **`B0`** (Rule/Regex + từ khóa, không LLM) → **`B1`** (LLM văn bản tự do, không schema/rules/mapping) → **`B2`** (LLM + JSON Schema + Zod + chuẩn hóa tiền/ngày, không outcome/mapping) → **`B3`** (Pipeline đề xuất đầy đủ). | Báo cáo đủ 4 nhóm kết quả cho từng cấu hình; không gán công lao cho thành phần khi chưa đo ablation. |
| **Đầu-cuối (End-to-End)** | 50 clip tập Test chạy trọn pipeline | Bảng 4 nhóm độc lập: **(a)** Trích xuất chính xác không cần sửa; **(b)** Từ chối/làm rõ đúng; **(c)** Trích xuất sai; **(d)** Lỗi kỹ thuật (JSON/parse sau retry, timeout/API). Kèm **Latency `p50` / `p95`**, **edit rate** và **tỷ lệ hoàn thành không cần sửa**. | Không gộp `(b)` vào `(c)/(d)`; **không loại mẫu lỗi `(d)`**; không dùng confidence tự khai của LLM làm calibration (`INV-10`). |
| **RQ3 — Khảo sát người dùng** | 5–10 tình nguyện viên trực tuyến, cùng bộ 5 giao dịch, thứ tự **AB/BA cân bằng** | Thời gian hoàn thành (log tự động từ bấm “Bắt đầu” → lưu thành công), số thao tác chủ động (chạm control, nhập/chốt trường, chọn tùy chọn, bắt đầu/dừng ghi âm — không tính cuộn/mở bàn phím), số lần sửa, thời gian chờ AI, số lỗi kỹ thuật, điểm Likert hài lòng. | Chỉ dùng **thống kê mô tả**, không suy rộng quá cỡ mẫu; tách rõ nhóm khảo sát với nhóm thu 100 clip (nếu trùng phải ghi rõ); lỗi kỹ thuật ghi riêng nhưng vẫn tính vào tổng thời gian. |

### 5.4. Quy tắc Đóng băng trước khi chạy Gate 5
Trước khi chạy tập Test 50 clip, bắt buộc ghi nhận bản snapshot đóng băng trong báo cáo và `DECISION_REGISTER.md`:
- Git commit SHA
- `STT_MODEL_ID` & `LLM_MODEL_ID` (Cloudflare Workers AI)
- `PROMPT_VERSION`, `SCHEMA_VERSION`, `LEXICON_VERSION`, `MAPPING_SNAPSHOT_VERSION`
- Nhiệt độ (`temperature`) và các tham số inference
- Chạy tập Test **đúng một lần duy nhất** (có thể chia thành 2 ngày nếu cần tránh chạm ngưỡng 10.000 Neurons/ngày, nhưng tuyệt đối không sửa prompt/code giữa chừng).
