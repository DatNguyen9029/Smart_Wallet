# Phụ lục Luận văn

## Phụ lục A. Đặc tả Prompt trích xuất `v1.1` và JSON Schema `v1.1`

Tệp cấu hình gốc được quản lý tại [prompts/extraction_v1.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/prompts/extraction_v1.md) và đồng bộ trực tiếp trong mã nguồn [src/lib/ai/prompts.ts](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/src/lib/ai/prompts.ts). Các thành phần bất biến của `PROMPT_VERSION = v1.1` gồm:

1. **Quy tắc bắt buộc trong System Prompt:** chỉ xử lý một giao dịch tách biệt trong một câu (từ hai giao dịch trở lên trả `outcome = "reject"`, `reason_code = "MULTIPLE_TRANSACTIONS"`, riêng mua nhiều món chung một tổng tiền tại một nơi vẫn là một giao dịch `extract`); từ chối câu lệnh điều khiển hệ thống, câu hỏi báo cáo hoặc dự định chưa phát sinh (`NOT_A_TRANSACTION`); không suy đoán khi thiếu số tiền hoặc gặp từ lóng mơ hồ trùng đơn vị vật lý (`outcome = "clarify"`, `reason_code = "MISSING_AMOUNT"` hoặc `"AMBIGUOUS_SLANG"`); giữ nguyên biểu thức thời gian (gồm cả phương ngữ ba miền như `bữa ni`, `hôm tê`, `bữa kia`, `sáng giờ`, `qua`, `hồi tối`) vào `date_expression` để server quy đổi xác định; ràng buộc `category_name` trong danh sách whitelist; chuẩn hóa động từ khẩu ngữ trong trường `note` tối đa `100` ký tự; chỉ điền `suggested_transcript` khi STT nghe sai âm vị/thanh điệu vô nghĩa (tuyệt đối không tự bịa số tiền và để `null` với phương ngữ hợp lệ).
2. **Tham số suy luận đóng băng:** `temperature = 0`, `max_tokens = 220`, 4 few-shots đại diện tinh gọn, `response_format = { type: "json_schema" }`, cho phép thử lại tối đa `1` lần khi phản hồi không khớp lược đồ Zod.
3. **12 trường bắt buộc của JSON Schema `SCHEMA_VERSION = v1.1`:** `outcome`, `reason_code`, `transaction_type`, `amount_raw`, `amount_vnd`, `date_expression`, `category_name`, `merchant`, `keyword`, `note`, `clarification_question`, `suggested_transcript`. Toàn bộ các khóa đều đặt `additionalProperties: false` nhằm ngăn trường dữ liệu lạ.

---

## Phụ lục B. Từ điển chuẩn hóa số tiền và từ lóng tiếng Việt (`LEXICON_VERSION = v1.0`)

Bảng dưới đây tóm tắt năm đơn vị từ lóng được phiên bản hóa tại [config/lexicon_v1.json](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/config/lexicon_v1.json), đi kèm danh từ ngữ cảnh dễ gây mơ hồ bắt buộc chuyển sang trạng thái hỏi làm rõ (`AMBIGUOUS_SLANG`).

| Từ lóng | Hệ số quy đổi (VND) | Danh từ ngữ cảnh mơ hồ bắt buộc hỏi lại | Ví dụ hợp lệ | Ví dụ mơ hồ (`clarify`) |
|---|---|---|---|---|
| `cành` | `1.000` | `cây`, `hoa`, `lá`, `đào`, `mai` | `50 cành`, `ba lăm cành` | `mua 2 cành hoa`, `vài trăm cành` |
| `xị` | `100.000` | `rượu`, `đế`, `gạo` | `hai xị`, `một xị hai` | `mấy xị`, `mua 2 xị rượu` |
| `lít` | `100.000` | `xăng`, `dầu`, `nước`, `sữa`, `mật ong`, `rượu`, `nhớt` | `ba lít`, `hai lít rưỡi` | `đổ 2 lít xăng`, `mua 5 lít nước lọc` |
| `củ` | `1.000.000` | `khoai`, `hành`, `tỏi`, `gừng`, `cải`, `cà rốt`, `sắn`, `đậu`, `lạc` | `một củ`, `hai củ tám` | `mua 3 củ khoai lang`, `vài củ` |
| `chai` | `1.000.000` | `nước`, `trà`, `bia`, `rượu`, `sữa`, `dầu`, `tương`, `mắm`, `gội`, `rửa` | `một chai rưỡi`, `một chai tám` | `mua 2 chai nước suối` |

Ngoài ra, từ điển quy định ngưỡng cảnh báo tham chiếu từ `1.000` đến `10.000.000 VND` (chỉ gắn mã `AMOUNT_OUT_OF_REFERENCE_RANGE`, không âm thầm xóa), danh sách lượng từ mơ hồ (`mấy`, `vài`, `đâu đó`, `tầm khoảng`, `khoảng chừng`, `không nhớ rõ`) và các biểu thức bằng 0 (`không đồng`, `0 đồng`, `0đ`, `miễn phí`, `free`).

---

## Phụ lục C. Tóm tắt Biểu mẫu đồng thuận điện tử tách biệt A/B

Nội dung đầy đủ được quản lý tại [docs/CONSENT_FORM.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/CONSENT_FORM.md) (trạng thái chờ GVHD xác nhận `S-03`, `S-04` trước khi mở thu thập chính thức). Biểu mẫu công bố minh bạch 10 mục bắt buộc:

1. Phạm vi dữ liệu thu thập (audio 3 đến 7 giây, transcript, vùng giọng tùy chọn; tuyệt đối không thu họ tên, email, số điện thoại hay dữ liệu tài chính thật).
2. Xử lý trung gian trong bộ nhớ tại Vercel Functions (gói Hobby, đã tắt AI training opt-out).
3. Xử lý STT tại Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo`, ZDR, lưu ý sub-processors ngoài Việt Nam gồm CoreWeave tại Mỹ và Nebius tại Anh).
4. Xử lý LLM tại Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, chỉ gửi transcript và tên danh mục, không gửi âm thanh).
5. Lưu trữ dữ liệu nghiên cứu tách biệt trên Supabase Free (`ap-southeast-1`, schema `research`, bucket private `research-audio`, signed URL tối đa 5 phút).
6. Cơ chế xóa ngay tệp âm thanh nếu tình nguyện viên chỉ chọn Đồng thuận A mà không chọn Đồng thuận B.
7. Nguyên tắc giả danh hóa (cấp mã ngẫu nhiên `P-XXXX` và mã rút lui `W-XXXX-XXXX`, không tuyên bố ẩn danh tuyệt đối).
8. Cam kết nhật ký `ai_logs` sạch PII, audio, transcript và signed URL.
9. Thời hạn lưu trữ và tiêu hủy toàn bộ dữ liệu gốc trong vòng 30 ngày sau buổi bảo vệ luận văn.
10. Quyền rút dữ liệu bất kỳ lúc nào qua `/research/withdraw` bằng mã rút lui trong thời hạn tối đa 7 ngày làm việc.

---

## Phụ lục D. Kịch bản 5 tác vụ và bảng câu hỏi khảo sát người dùng AB/BA (RQ3)

Bộ 5 tình huống trung tính được cố định tại [src/lib/study/scenarios.ts](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/src/lib/study/scenarios.ts) và mô tả quy trình tại [docs/USER_STUDY_PROTOCOL.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/USER_STUDY_PROTOCOL.md). Người tham gia từ `U-01` đến `U-10` được phân nhóm xen kẽ: mã lẻ (`U-01, U-03, U-05, U-07, U-09`) thực hiện thứ tự `AB` (Nhập tay trước, Giọng nói sau); mã chẵn (`U-02, U-04, U-06, U-08, U-10`) thực hiện thứ tự `BA` (Giọng nói trước, Nhập tay sau).

| Mã tác vụ | Loại | Số tiền (VND) | Mốc ngày | Danh mục chuẩn | Mô tả tình huống trung tính |
|---|---|---|---|---|---|
| `T1` | Chi tiêu (`expense`) | `45.000 VND` | Hôm nay (`T`) | `Ăn uống` | Ăn sáng phở bò |
| `T2` | Chi tiêu (`expense`) | `60.000 VND` | Hôm qua (`T-1`) | `Di chuyển` | Đổ xăng xe máy |
| `T3` | Chi tiêu (`expense`) | `125.000 VND` | Hôm nay (`T`) | `Hóa đơn & Tiện ích` | Đóng tiền nước sinh hoạt |
| `T4` | Chi tiêu (`expense`) | `250.000 VND` | Hôm kia (`T-2`) | `Mua sắm` | Mua áo sơ mi trên Shopee |
| `T5` | Thu nhập (`income`) | `1.500.000 VND` | Hôm nay (`T`) | `Lương & Trợ cấp` | Nhận tiền làm thêm tuần này |

Sau khi hoàn thành đủ 10 lượt (`5` tác vụ x `2` phương thức), hệ thống ghi nhận 5 câu đánh giá thang Likert (`1` đến `5` điểm) cùng hai ô phản hồi mở (điểm hài lòng và điểm cần cải thiện) vào bảng `research.user_study_surveys`.

---

## Phụ lục E. Danh mục minh chứng vận hành `0 VNĐ/tháng` và quy trình sau bảo vệ

Theo [docs/DEPLOYMENT_VERCEL_CHECKLIST.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/DEPLOYMENT_VERCEL_CHECKLIST.md), nhóm duy trì bốn quy trình vận hành an toàn:

1. **Minh chứng tài khoản miễn phí:** Ảnh chụp trang cài đặt tắt AI Training trên Vercel Hobby (`docs/Ảnh minh chứng/Tắt data_preference trên vercel.jpg`) và ảnh chụp gói Cloudflare Workers AI Free không gắn thẻ (`docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`).
2. **Chống tạm dừng Supabase Free:** Truy cập ứng dụng hoặc gọi `GET https://smart-wallet-td.vercel.app/api/health` tối thiểu 1 lần mỗi 5 đến 6 ngày.
3. **Sao lưu định kỳ không commit lên Git:** Chạy `pg_dump` schema `public` trước mốc đóng băng Gate 4/5 và tuyệt đối không đưa tệp dump vào kho mã nguồn.
4. **Tiêu hủy dữ liệu sau bảo vệ (`D-15`):** Trong vòng `30` ngày sau buổi bảo vệ luận văn, xóa sạch mọi tệp trong bucket `research-audio` và xóa toàn bộ dòng trong các bảng `research.clips`, `research.participants`, `research.withdrawal_requests`, `research.user_study_trials`, `research.user_study_surveys`.
