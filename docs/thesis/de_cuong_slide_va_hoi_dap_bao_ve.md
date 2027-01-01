# Đề cương Slide Bảo vệ, Kịch bản Demo và Câu hỏi Phản biện Hội đồng

Tài liệu này giúp chuẩn bị trọn vẹn buổi bảo vệ luận văn tốt nghiệp (thời lượng trình bày đề xuất `12` đến `15` phút, demo `3` đến `4` phút, hỏi đáp hội đồng `10` đến `15` phút) cho đề tài **Ví Thông Minh (Smart Wallet)**.

---

## 1. Bố cục chi tiết 18 Slide bảo vệ

| Slide | Tiêu đề slide | Nội dung cốt lõi và trực quan nên đưa lên | Thời lượng |
|---|---|---|---|
| 1 | Trang bìa | Tên đề tài chính thức, SVTH Nguyễn Thành Đạt (B2303806), GVHD ThS. Võ Huỳnh Trâm, logo Trường CNTT&TT, ĐH Cần Thơ | 20 giây |
| 2 | Bài toán và động lực | Ma sát nhập tay 5 trường trên điện thoại; 4 dạng khó của câu chi tiêu tiếng Việt (`bốn lăm ngàn`, `một trăm mốt`, `2 lít xăng`, `hôm thứ năm này`, `đá tô phở`) | 50 giây |
| 3 | Hiện trạng và khoảng trống | Bảng đối chiếu gọn MISA, MoneyLover, Regex thuần và Ví Thông Minh (kiến trúc lai có kiểm soát, 0 VNĐ/tháng, đánh giá tách tầng) | 50 giây |
| 4 | Mục tiêu và 3 câu hỏi nghiên cứu | Mục tiêu tổng thể; phát biểu ngắn gọn `RQ1` (STT), `RQ2` (Trích xuất & Ablation `B0-B3`), `RQ3` (Khảo sát AB/BA) | 45 giây |
| 5 | Phạm vi và ràng buộc cứng | AI cốt lõi sâu, quản lý thu chi đủ dùng; ngân sách 0 VNĐ không thẻ; trung thực trạng thái thiết bị Android thật và iOS (`D-03`) | 40 giây |
| 6 | Kiến trúc tổng thể 4 biên tin cậy | Chèn **Hình 3.1** (`hinh_3_1_architecture.png`): PWA Client, Vercel Functions `sin1`, Cloudflare Workers AI, Supabase `ap-southeast-1` | 60 giây |
| 7 | Mô hình Use Case và phân quyền | Chèn **Hình 3.2** (`hinh_3_2_uc_overview.png`) và **Hình 3.3** (`hinh_3_3_uc_ai_flow.png`); tham chiếu **Hình 3.9**, **Hình 3.10** cho phân hệ thu chi, quản trị và thực nghiệm | 50 giây |
| 8 | Pipeline AI 2 tầng và quy tắc xác định | Chèn **Hình 3.4** (`hinh_3_4_activity_ai.png`) và **Hình 3.11** (`hinh_3_11_activity_rules_engine.png`): STT Whisper, LLM JSON Schema, Zod, chuẩn hóa tiền/từ lóng/ngày/thứ/mapping/ghi chú | 60 giây |
| 9 | Đảm bảo không tự lưu và Idempotency | Chèn **Hình 3.5** (`hinh_3_5_sequence_confirm.png`) và **Hình 3.6** (`hinh_3_6_state_draft.png`): nhấn mạnh `INV-01` và `INV-04` | 50 giây |
| 10 | Thiết kế CSDL vật lý và cô lập RLS | Chèn **Hình 3.8** (`hinh_3_8_erd_schemas.png`) và tham chiếu **Hình 3.12** (ngân sách/CSV), **Hình 3.13** (SSR/RLS): 6 bảng `public` + 5 bảng `research`, khóa `service_role`, 2 bucket private | 45 giây |
| 11 | Cải tiến kỹ thuật thực tế: WAV 16 kHz, `< 5s` & `"Ý bạn là: ..."` | Chèn **Hình 4.1** (`hinh_4_1_wav_pipeline.png`); minh họa cắt im lặng `[850ms, 9950ms]`, tắt tranh chấp micro trên Android, khôi phục âm vị `"cơm sượng hệt hai mưới nghìn"` -> `"cơm sườn hết hai mươi nghìn"` chuyển `0 ms`, `"Đổ xăng"` -> `Di chuyển` kèm chip `20k..500k` | 60 giây |
| 12 | Giao diện sản phẩm thực tế | Ghép 4 ảnh chụp thật từ Android (`voice`, `review 50.000 VND + Ý bạn là`, `budgets 80%/100%`, `reports`) và 1 ảnh PC `/admin` | 50 giây |
| 13 | Kiểm thử phần mềm và bảo mật 4 tầng | Chèn **Hình 4.3** (`hinh_4_3_testing_pipeline.png`), tham chiếu **Hình 4.2** (triển khai 0 VNĐ): `130/130` unit tests (`27` file), `19/19` RLS (`SEC-01..SEC-07`), `16/16` E2E, Android #1 (`Redmi Note 15 5G`) & PC Admin (`Acer Nitro AN515-55`) PASS, `250` mapping mặc định trên Production, `0` secret rò rỉ; iOS giữ `NEEDS REAL IPHONE VERIFICATION` (`D-03`) | 45 giây |
| 14 | Thiết kế thực nghiệm và chống rò rỉ | Chèn **Hình 5.1** (`hinh_5_1_eval_protocol.png`), tham chiếu **Hình 3.14** (đồng thuận A/B): `100` clip (`50` Dev / `50` Test speaker-disjoint), `50` edge, `20` OOS, khóa Gate 5 chạy 1 lần | 50 giây |
| 15 | Kết quả Ablation `B0 - B3` và an toàn OOS | Chèn **Hình 5.2** (`hinh_5_2_dev_ablation.png`) và **Hình 5.3** (`hinh_5_3_oos_safety.png`); `Dev-50 B3`: `44/50` `(a)` + `6/50` `(b)` (`p95 = 3.442 ms`), `Edge-50 B3`: `37/50` `(a)` + `12/50` `(b)`, `OOS-20 B3`: `20/20` (`p95 = 2.874 ms`); nêu rõ ghi chú dữ liệu Dev/Edge và cập nhật Test sau Gate 5 | 75 giây |
| 16 | Phân tích biên lỗi thực nghiệm và khảo sát RQ3 | Đối chiếu cách khắc phục 4 biên lỗi `DEV-023/035/038/045`, phân tích ca xung đột `EDGE-042` (`mappingConflict = true`) và tham chiếu **Hình 5.4** (`hinh_5_4_abba_user_study.png`) cho khảo sát `RQ3` AB/BA sau khi hoàn tất Gate 5 | 55 giây |
| 17 | Kết luận, hạn chế và hướng phát triển | Chốt theo `RQ1-RQ3`, nhấn mạnh 5 hạn chế thực tế (đặc biệt iOS, cỡ mẫu, độ trễ) và hướng mở rộng tách nhiều giao dịch | 45 giây |
| 18 | Cảm ơn và mời Hội đồng đặt câu hỏi | Hiển thị URL live `https://smart-wallet-td.vercel.app` và mã QR mở nhanh | 15 giây |

---

## 2. Kịch bản Demo trực tiếp (3 đến 4 phút) và phương án dự phòng

### Kịch bản chính trên điện thoại Android thật
1. **Mở PWA từ màn hình chính:** chứng minh mở dạng standalone toàn màn hình trên `https://smart-wallet-td.vercel.app`.
2. **Ca chuẩn (`extract`):** bấm ghi âm, nói *"Hôm thứ năm này tôi ăn phở hết 50 ngàn"*. Chỉ cho Hội đồng thấy thanh đo âm lượng, bản phát lại RAM, transcript chính xác, ngày tự quy đổi chính xác (Thứ Năm của tuần đó), số tiền **`50.000 VND`**, danh mục **`Ăn uống`**, ghi chú chuẩn hóa **`Ăn phở`**. Bấm **Xác nhận lưu**.
3. **Ca khẩu ngữ mơ hồ (`clarify`):** nhập hoặc nói *"Hôm qua đổ hai lít xăng"*. Chứng minh hệ thống **không đoán `200.000 VND`**, hiển thị cảnh báo `AMBIGUOUS_SLANG` và hỏi lại người dùng.
4. **Ca nhiều giao dịch (`reject`):** nhập *"Sáng ăn phở 45k, trưa uống trà sữa 35k"*. Chứng minh hệ thống từ chối an toàn (`MULTIPLE_TRANSACTIONS`) và hướng dẫn tách câu.
5. **Chứng minh quản trị sạch PII (`/admin` trên PC):** mở bảng `ai_logs` cho thấy có độ trễ, model ID, `edited_fields` nhưng **không có** transcript, audio hay email; chứng minh báo cáo tháng và xuất CSV mở đúng tiếng Việt trong Excel.

### Phương án dự phòng khi mạng hội trường nghẽn hoặc chạm quota AI
- Luôn mở sẵn **Video demo dự phòng** (đã quay trước Gate 4) trên tab phụ của laptop thuyết trình.
- Nếu Cloudflare chậm hoặc trả `503 PROVIDER_QUOTA_EXCEEDED`, tận dụng chính tình huống đó để minh họa cơ chế **suy giảm mềm (graceful degradation)** sang ô nhập câu chữ hoặc nhập tay, sau đó phát tiếp đoạn video tương ứng.

---

## 3. Bộ 12 câu hỏi phản biện thường gặp và gợi ý trả lời

1. **Vì sao nhóm không dùng Web Speech API (`SpeechRecognition`) miễn phí ngay trên trình duyệt cho nhanh và giảm độ trễ?**
   - Web Speech API có mức độ hỗ trợ và độ chính xác tiếng Việt không đồng đều giữa Chrome Android và Safari iOS, đồng thời không cho kiểm soát tham số chuyên miền (`vad_filter`, `initial_prompt`). Đề tài gửi âm thanh đã chuẩn hóa WAV PCM `16 kHz` về `CloudflareSTTProvider` (`@cf/openai/whisper-large-v3-turbo`) nhằm đảm bảo nhất quán đa nền tảng và tách bạch tầng đánh giá `RQ1`.

2. **Vì sao chọn Progressive Web App (PWA) thay vì React Native hoặc Flutter?**
   - Mục tiêu luận văn là 12 tuần, một cơ sở mã duy nhất cho cả Android, iOS và trang quản trị PC mà không mất phí tài khoản kho ứng dụng (`0 VNĐ/tháng`, không Apple Developer Program). PWA vẫn cho phép cài ra màn hình chính, ghi âm qua `MediaRecorder`, lưu nháp IndexedDB và phát hành bản sửa lỗi tức thì qua HTTPS (`https://smart-wallet-td.vercel.app`).

3. **Nhóm chưa có iPhone cá nhân thì dựa vào đâu để tuyên bố hỗ trợ đa nền tảng?**
   - Đề tài giữ nguyên tắc trung thực học thuật (`D-03`): **không tuyên bố** đã xác minh hoàn toàn trên iOS nếu chưa có biên bản test trên iPhone thật. Thiết kế tuân thủ các API chuẩn hỗ trợ trên Safari (`isTypeSupported()`, phát lại `audio/mp4`, hướng dẫn Add to Home Screen), và ghi rõ trạng thái `NEEDS REAL IPHONE VERIFICATION` ở mọi bảng kiểm thử cho tới khi mượn máy thật trước Gate 4.

4. **Nếu LLM đọc sai số tiền tiếng Việt (ví dụ `"một trăm mốt"` đoán thành `121.000`) thì hệ thống giải quyết ra sao?**
   - Đề tài không tin trực tiếp số học của LLM. Phía sau Zod là bộ chuẩn hóa tất định `src/lib/rules/money-normalizer.ts` đọc từ `config/lexicon_v1.json`. Thực tế trên tập Dev-50 (`DEV-026`), LLM tính nhầm `"một trăm mốt"` thành `121.000`, nhưng `money-normalizer.ts` đã ghi đè chính xác thành `110.000`, nâng độ chính xác tiền trên Dev-50 lên **`44/44 (100%)`**.

5. **Vì sao `"đổ 2 lít xăng"` không bị hệ thống đổi thành `200.000 VND`?**
   - Trong `config/lexicon_v1.json`, mỗi từ lóng đều khai báo danh sách danh từ ngữ cảnh dễ trùng đơn vị vật lý (như `lít` đi với `xăng`, `dầu`, `nước`; `chai` đi với `nước`, `bia`, `trà`). Hàm `detectAmbiguousMoneyInTranscript()` quét toàn bộ câu gốc nên kể cả khi LLM lỡ đoán `200000`, tầng quy tắc vẫn cưỡng chế chuyển về `clarify` (`AMBIGUOUS_SLANG`) và xóa giá trị tiền đoán.

6. **Chứng minh thế nào rằng AI không tự lưu giao dịch và không tạo trùng khi mạng chập chờn?**
   - Về thiết kế (`INV-01`), các Route Handler `/api/ai/parse-voice` và `/api/ai/parse-text` hoàn toàn không có lệnh ghi vào bảng `transactions`. Giao dịch chỉ được ghi tại `POST /api/transactions/confirm` kèm ràng buộc `UNIQUE (user_id, request_id)` ở PostgreSQL (`INV-04`). Khi gửi lại hoặc nhấn đúp cùng `request_id`, DB trả mã `23505`, backend đọc lại bản ghi cũ và trả `HTTP 200` (`idempotentReplay: true`).

7. **Làm sao bảo đảm quyền riêng tư cho người dùng và cho quản trị viên không xem được chi tiêu cá nhân?**
   - Mọi bảng nghiệp vụ đều bật PostgreSQL Row Level Security (RLS) đối chiếu `auth.uid() = user_id` (`INV-05`). Vai trò quản trị lưu ở bảng riêng `user_roles`, kiểm tra qua hàm `is_admin()` ở server (`INV-06`), và bảng `transactions` không có policy cho phép Admin đọc dòng của người khác (đã xác minh `19/19` qua `npm run verify:security` và `403 FORBIDDEN` trên API).

8. **Tại sao trong luận văn nhóm dùng thuật ngữ "giả danh hóa" chứ không gọi là "ẩn danh hóa"?**
   - Giọng nói tự nhiên mang đặc trưng sinh trắc học có thể nhận diện lại người nói dù đã bỏ họ tên, email và số điện thoại. Do đó, việc thay danh tính bằng mã `P-XXXX` và mã rút lui `W-XXXX-XXXX` chỉ là **giả danh hóa (pseudonymization)**, không được tuyên bố ẩn danh tuyệt đối.

9. **Thực nghiệm tách 4 cấu hình Ablation `B0, B1, B2, B3` chứng minh được điều gì?**
   - Nếu chỉ đo `B3`, người đọc không biết độ chính xác đến từ LLM hay từ các lớp thiết kế kiểm soát. Chạy cùng bộ câu trên `B0` (regex thuần), `B1` (LLM tự do), `B2` (LLM kèm JSON Schema) và `B3` (pipeline đầy đủ kèm quy tắc an toàn, phương ngữ ba miền, khôi phục âm vị và `250` mapping) giúp định lượng rõ đóng góp riêng của từng tầng kiến trúc.

10. **Có nguy cơ phát sinh chi phí khi dùng Cloudflare Workers AI, Vercel và Supabase không?**
    - Cả ba dịch vụ đều dùng gói miễn phí không gắn thẻ thanh toán (`D-12`). Khi chạm ngưỡng `10.000 Neurons/ngày` của Cloudflare (HTTP `429` hoặc mã `3036`), backend chủ động dừng gọi AI, trả `503 PROVIDER_QUOTA_EXCEEDED` và chuyển người dùng sang nhập câu chữ hoặc nhập tay; tuyệt đối không tự động bật billing hay đổi sang provider trả phí.

11. **Vì sao Service Worker không cache API để ứng dụng dùng offline hoàn toàn như app native?**
    - Caching API tài chính trong bộ nhớ đệm trình duyệt tiềm ẩn rủi ro lộ dữ liệu nếu dùng chung thiết bị hoặc dữ liệu lỗi thời sau khi đổi tài khoản. Đề tài chỉ cache app shell tĩnh, còn bản nháp câu chữ chưa gửi lưu riêng trong IndexedDB có hạn tự xóa `24 giờ` và yêu cầu người dùng bấm gửi lại thủ công (`INV-08`).

12. **Điểm hạn chế lớn nhất hiện nay của giải pháp và hướng nâng cấp ưu tiên là gì?**
    - Hạn chế kỹ thuật đáng chú ý là độ trễ nối tiếp hai tầng STT và LLM trên gói miễn phí (khoảng `3` đến `7` giây) và chưa hỗ trợ tách nhiều giao dịch trong một câu nói. Hướng ưu tiên tiếp theo là bổ sung chế độ tách nhiều giao dịch thành danh sách bản nháp hàng loạt (vẫn giữ bước xác nhận của người dùng) và nghiên cứu mô hình nhận dạng cục bộ nhằm giảm độ trễ mạng.
