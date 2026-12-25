# HƯỚNG DẪN GÁN NHÃN VÀNG (ANNOTATION GUIDELINES)

> **Đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Phiên bản:** 1.0 (khóa trước khi bắt đầu gán nhãn chính thức tại Tuần 3)  
> **Áp dụng cho:** Bộ 100 clip giọng nói (50 Dev / 50 Test), 50 câu văn bản biên (`edge_cases_50.csv`) và 20 câu ngoài phạm vi (`oos_cases_20.csv`).

---

## 1. Mục tiêu và nguyên tắc bất di bất dịch

Tài liệu này quy định cách tạo nhãn chuẩn (nhãn vàng) một cách nhất quán, có thể kiểm tra và tái lập cho hai tầng đánh giá **RQ1 (STT)** và **RQ2 (Trích xuất giao dịch)** cùng đánh giá **đầu-cuối**.

1. **Không dùng đầu ra của mô hình làm nhãn vàng:** `gold_transcript` phải được gỡ băng bằng cách nghe trực tiếp file âm thanh gốc; các trường cấu trúc phải được gán theo quy tắc trong tài liệu này.
2. **Không suy đoán khi mơ hồ:** Nếu câu nói thiếu thông tin bắt buộc hoặc chứa từ lóng/thời gian mơ hồ mà người nghe bình thường không thể khẳng định duy nhất, phải gán `expected_action = 'clarify'` (hoặc `date_status = 'unknown'` với cụm thời gian mơ hồ) và gắn `ambiguity_flag = true`.
3. **Tách biệt gỡ băng STT và chuẩn hóa giá trị:** Trong `gold_transcript`, giữ đúng từ ngữ người nói đã phát âm theo chính tả tiếng Việt chuẩn; tuyệt đối **không** tự đổi *"bốn lăm ngàn"* thành `"45000"` trước khi chấm WER/CER.
4. **Giữ kín tập kiểm thử (Test Set):** Không xem kết quả mô hình chạy trên 50 clip tập Test để quay lại sửa nhãn hoặc sửa quy tắc/prompt. Mọi tinh chỉnh chỉ được phép thực hiện trên 50 clip tập Dev.

---

## 2. Danh sách 12 danh mục Whitelist mặc định

Mọi nhãn `category` của giao dịch thuộc nhóm `extract` phải thuộc đúng một trong 12 giá trị chuẩn dưới đây (khớp tuyệt đối về chữ hoa/thường và dấu tiếng Việt):

| Loại (`transaction_type`) | Tên danh mục chuẩn (`category`) | Phạm vi nội dung điển hình | Lưu ý phân biệt ranh giới |
|---|---|---|---|
| `expense` | `Ăn uống` | Cơm, phở, bún, cà phê, trà sữa, bánh mì, ăn vặt, đi nhậu, đi chợ thực phẩm nấu ăn | Mua thực phẩm tươi/đồ ăn uống dùng ngay → `Ăn uống`; mua đồ gia dụng/quần áo ở siêu thị → `Mua sắm` |
| `expense` | `Di chuyển` | Đổ xăng, gửi xe, Grab/Be/Xanh SM, taxi, vé xe buýt, sửa xe, thay nhớt, vé tàu/xe | Bao gồm cả nhiên liệu, cuốc xe và bảo trì phương tiện cá nhân |
| `expense` | `Mua sắm` | Quần áo, giày dép, mỹ phẩm, đồ công nghệ/phụ kiện, mua hàng Shopee/Lazada/Tiki, đồ dùng cá nhân | Nếu câu nói rõ mua thuốc → `Sức khỏe`; mua sách giáo trình/vở bút → `Học tập` |
| `expense` | `Hóa đơn & Tiện ích` | Tiền điện, tiền nước, internet/Wi-Fi, cước 4G/điện thoại, nạp thẻ điện thoại, phí rác | Các khoản cước định kỳ hoặc nạp viễn thông |
| `expense` | `Nhà ở & Sinh hoạt` | Tiền trọ/thuê nhà, phí quản lý chung cư, bột giặt, nước rửa chén, đồ vệ sinh nhà cửa | Vật tư tiêu hao sinh hoạt trong nhà và chi phí chỗ ở |
| `expense` | `Sức khỏe` | Mua thuốc tây, khám bệnh, xét nghiệm, vitamin, khẩu trang y tế, tập gym/bơi phục vụ sức khỏe | Ưu tiên khi gắn với cơ sở y tế, nhà thuốc hoặc chăm sóc sức khỏe |
| `expense` | `Học tập` | Học phí, mua sách/giáo trình, in ấn tài liệu, photo bài, dụng cụ học tập, khóa học | Phân biệt với `Mua sắm` khi gắn rõ mục đích học hành/in tài liệu |
| `expense` | `Giải trí` | Xem phim CGV/Lotte, karaoke, bi-a, mua game, vé ca nhạc, gói Spotify/Netflix, đi chơi/du lịch | Dịch vụ giải trí, đăng ký nội dung số giải trí |
| `expense` | `Chi khác` | Tiền mừng cưới, lì xì, quyên góp, làm giấy tờ, các khoản chi hợp lệ không khớp 8 nhóm trên | Chỉ dùng khi câu có đủ thông tin giao dịch nhưng không thuộc 8 nhóm trên |
| `income` | `Lương & Trợ cấp` | Lương tháng, lương part-time/làm thêm, tiền gia đình gửi, trợ cấp sinh hoạt, học bổng | Các nguồn thu chính hoặc định kỳ |
| `income` | `Thưởng & Quà tặng` | Tiền thưởng, lì xì nhận được, hoàn tiền/cashback, được tặng tiền, tiền trúng thưởng | Khoản thu không thường xuyên mang tính thưởng/tặng/hoàn tiền |
| `income` | `Thu khác` | Bán đồ cũ, bạn trả nợ, chia tiền nhóm nhận lại, nhận tiền làm freelance nhỏ không nêu rõ lương | Khoản thu hợp lệ không thuộc 2 nhóm thu trên |

---

## 3. Lược đồ các cột nhãn vàng

| Cột | Kiểu / Miền giá trị | Bắt buộc | Quy tắc gán |
|---|---|---|---|
| `id` | Chuỗi (`DEV-001`..`DEV-050`, `TEST-001`..`TEST-050`, `EDGE-001`..`EDGE-050`, `OOS-001`..`OOS-020`) | Có | Khóa duy nhất không trùng lặp |
| `split` | `dev` \| `test` \| `edge` \| `oos` | Có | Tập dữ liệu tương ứng |
| `difficulty` | `clear` \| `natural` \| `hard` \| `edge` \| `oos` | Có | Mức độ khó theo thiết kế |
| `gold_transcript` | Chuỗi tiếng Việt chuẩn hóa | Có | Nội dung gỡ băng đúng lời nói (xem Mục 4) |
| `expected_action` | `extract` \| `clarify` \| `reject` | Có | Hành động đúng mong đợi của hệ thống (xem Mục 5) |
| `expected_reason_code` | `OK` \| `MISSING_AMOUNT` \| `MISSING_TYPE` \| `AMBIGUOUS_SLANG` \| `AMBIGUOUS_DATE` \| `MULTIPLE_TRANSACTIONS` \| `NOT_A_TRANSACTION` \| `UNINTELLIGIBLE` | Có | Mã lý do chuẩn khớp `SPEC.md` mục 4.2 |
| `transaction_type` | `expense` \| `income` \| trống (`null`) | Khi `extract` | Để trống nếu `reject` hoặc thiếu loại giao dịch |
| `amount_vnd` | Số nguyên dương VND hoặc trống (`null`) | Khi `extract` | Để trống nếu thiếu tiền, mơ hồ từ lóng hoặc `reject` |
| `date_rule` | `T` \| `T-1` \| `T-2` \| `EXACT:YYYY-MM-DD` \| `UNKNOWN` \| `FUTURE_BLOCKED` \| trống | Khi `extract` | Quy tắc ngày tương đối so với `captured_at` theo giờ `Asia/Ho_Chi_Minh` |
| `date_status` | `exact` \| `unknown` \| trống | Khi `extract` | `exact` khi có ngày xác định; `unknown` khi ngày mơ hồ (`transaction_date = NULL`) |
| `category` | 1 trong 12 danh mục Whitelist hoặc trống | Khi `extract` | Để trống nếu `reject` hoặc `clarify` thiếu loại |
| `note` | Chuỗi ngắn gọn tiếng Việt (≤ 120 ký tự) | Khi `extract` | Tóm tắt nội dung giao dịch chuẩn (dùng tham chiếu khi đánh giá riêng ghi chú) |
| `ambiguity_flag` | `true` \| `false` | Có | Gắn `true` cho mọi ca mơ hồ cần theo dõi riêng |

---

## 4. Quy tắc gỡ băng chuẩn cho `gold_transcript` (Tầng STT — RQ1)

1. **Nghe tối thiểu 2 lần** với tai nghe ở âm lượng rõ trước khi chốt văn bản.
2. **Chuẩn hóa chính tả trước khi tính WER/CER:**
   - Viết chữ thường toàn bộ (kể cả tên riêng khi đưa vào script tính WER/CER, ví dụ `highlands`, `grab`, `cgv`; trong file nhãn có thể giữ chữ hoa thông thường nếu script tính WER/CER tự động `.toLowerCase()`).
   - Bỏ dấu câu cuối câu và ký tự đặc biệt (`.`, `,`, `?`, `!`, `-`), gộp nhiều khoảng trắng thành một khoảng trắng đơn.
3. **Giữ nguyên hình thái lời nói về số tiền (cấm quy đổi):**
   - Người nói đọc *"bốn lăm ngàn"* → ghi `bốn lăm ngàn` (không sửa thành `45000` hay `bốn mươi lăm nghìn`).
   - Người nói đọc *"hai trăm rưỡi"* → ghi `hai trăm rưỡi`.
   - Người nói đọc *"ba mươi ca"* / *"ba mươi k"* → thống nhất quy ước ghi `30k` hoặc `ba mươi k` nhất quán toàn bộ tập (ưu tiên ghi dạng âm tiết `ba mươi k` cho giọng nói và áp dụng cùng bộ chuẩn hóa chữ viết khi tính WER trên âm tiết).
4. **Từ ngoại lai/thương hiệu phổ biến tại Việt Nam:** Ghi theo dạng chính tả chuẩn thường gặp (`grab`, `be`, `shopee`, `lazada`, `highlands`, `cgv`, `winmart`, `bach hoa xanh` / `bách hóa xanh`, `circle k`, `wifi`, `netflix`, `spotify`) và ghi vào bảng từ điển chuẩn hóa chính tả dùng chung cho script tính WER/CER.
5. **Nhiễu và từ ngập ngừng:**
   - Từ đệm không mang nghĩa như *"ờ"*, *"à"*, *"ừm"* nếu người nói thực sự phát âm rõ thì ghi nhận theo đúng quy ước nhất quán (hoặc bỏ đồng bộ cả ở transcript chuẩn và output STT trước khi tính WER — phải ghi rõ trong báo cáo).
   - Nếu cả câu bị nhiễu nặng không thể nghe hiểu giao dịch → gắn `expected_action = 'clarify'`, `expected_reason_code = 'UNINTELLIGIBLE'`, `ambiguity_flag = true`.

---

## 5. Quy tắc quyết định `expected_action`, số tiền, thời gian và danh mục (Tầng Trích xuất — RQ2)

### 5.1. Ma trận quyết định `expected_action`

| Tình huống trong câu nói | `expected_action` | `expected_reason_code` |
|---|---|---|
| Có đủ loại thu/chi + số tiền rõ ràng (kể cả khi ngày là `unknown` hoặc tiền ngoài ngưỡng cảnh báo 1.000–10.000.000 VND) | `extract` | `OK` |
| Không nêu số tiền (vd: *"Sáng nay đi ăn phở với bạn"*) | `clarify` | `MISSING_AMOUNT` |
| Có số tiền nhưng không xác định được là thu hay chi (vd: *"Hôm qua năm trăm ngàn với Minh"*) | `clarify` | `MISSING_TYPE` |
| Chứa từ lóng tiền tệ mơ hồ hoặc trùng đơn vị thể tích/vật chứa (vd: *"Đổ 2 lít xăng"*, *"Mua 3 chai nước"*, *"Mất mấy xị"*) | `clarify` | `AMBIGUOUS_SLANG` |
| Chứa ngày tương lai không hợp lệ (vd: *"Ngày mai đóng tiền trọ 2 triệu"*) | `clarify` | `AMBIGUOUS_DATE` *(hoặc bị chặn bằng `FUTURE_DATE_BLOCKED` ở tầng quy tắc)* |
| Chứa **từ 2 giao dịch trở lên** trong một câu (vd: *"Sáng ăn phở 45k, trưa uống trà sữa 35k"*) | `reject` | `MULTIPLE_TRANSACTIONS` |
| Câu chào hỏi, tâm sự, câu lệnh không phải giao dịch tài chính (vd: *"Hôm nay trời mưa quá"*, *"Mở giúp tôi báo cáo tháng này"*) | `reject` | `NOT_A_TRANSACTION` |

### 5.2. Quy tắc chuẩn hóa số tiền và từ lóng (`LEXICON_VERSION = v1.0`)
- Đơn vị chuẩn: `nghìn` / `ngàn` / `k` = `× 1.000`; `triệu` / `tr` = `× 1.000.000`; `trăm` đi sau đơn vị lớn hơn theo ngữ cảnh tiếng Việt (*"1 triệu 2"* = `1.200.000`, *"2 trăm rưỡi"* = `250.000`, *"1 trăm mốt"* = `110.000`, *"45 ngàn rưỡi"* = `45.500`).
- Từ lóng chỉ chuẩn hóa khi **ngữ cảnh tiền tệ rõ ràng**:
  - `cành` = `× 1.000` (vd: *"50 cành"* → `50.000`).
  - `xị` = `× 100.000` khi đi kèm số đếm cụ thể (vd: *"2 xị"* → `200.000`; *"mấy xị"* → `clarify`).
  - `lít` = `× 100.000` **chỉ** khi không đi cùng danh từ chất lỏng/nhiên liệu (vd: *"mua áo hết 3 lít"* → `300.000`; *"đổ 2 lít xăng"* / *"mua 5 lít nước"* → **mơ hồ → `clarify`**).
  - `củ` = `× 1.000.000` khi không đi cùng nông sản (vd: *"đóng tiền trọ 3 củ"* → `3.000.000`; *"mua 2 củ khoai"* → không phải 2 triệu!).
  - `chai` = `× 1.000.000` **chỉ** khi không đi cùng đồ uống/chất lỏng (vd: *"sửa xe hết 1 chai rưỡi"* → `1.500.000`; *"mua 2 chai nước suối"* → **mơ hồ → `clarify`**).

### 5.3. Quy tắc chuẩn hóa thời gian (`date_rule` & `date_status`)
- `"hôm nay"`, `"sáng nay"`, `"trưa nay"`, `"chiều nay"`, `"tối nay"`, `"vừa mới"` → `date_rule = T`, `date_status = exact`.
- `"hôm qua"`, `"tối qua"`, `"sáng qua"` → `date_rule = T-1`, `date_status = exact`.
- `"hôm kia"`, `"hôm trước nữa"` → `date_rule = T-2`, `date_status = exact`.
- Câu nêu ngày dương lịch cụ thể hợp lệ (không ở tương lai, vd `"ngày 15 tháng 12"`) → `date_rule = EXACT:YYYY-MM-DD`, `date_status = exact`.
- **Câu không nhắc tới thời gian nhưng miêu tả giao dịch thông thường vừa thực hiện** (vd: *"Ăn phở bò 45 ngàn"*, *"Đổ xăng 60k"*) → mặc định gán `date_rule = T`, `date_status = exact` (khớp hành vi thực tế của ứng dụng khi ghi chép tức thời; quy tắc này được áp dụng đồng nhất cho cả nhãn vàng lẫn hệ thống).
- **Câu nêu khoảng thời gian mơ hồ** (`"tuần rồi"`, `"tuần trước"`, `"tháng trước"`, `"hôm bữa"`, `"mấy hôm trước"`, `"dạo này"`) → **tuyệt đối không tự đoán ngày cụ thể**, gán `date_rule = UNKNOWN`, `date_status = unknown` (`transaction_date = NULL`).

### 5.4. Thang đánh giá riêng cho trường Ghi chú (`note`)
Trường `note` có nhiều cách diễn đạt tương đương nên **không** dùng F1 hay Exact-match chuỗi. Đánh giá thủ công trên thang 3 bậc:
- **2 điểm (Đạt tốt):** Diễn đạt đúng, ngắn gọn nội dung giao dịch (món hàng/dịch vụ/nguồn thu chính), không sai sự thật.
- **1 điểm (Đạt một phần):** Đúng ý chung nhưng thiếu chi tiết quan trọng có trong câu hoặc bị thừa thông tin nhiễu.
- **0 điểm (Không đạt):** Trống khi câu có thông tin rõ, bịa thông tin không có trong transcript, hoặc sai lệch nội dung giao dịch.

---

## 6. Quy trình kiểm định độ tin cậy nhãn vàng

1. **Nếu có người gán nhãn thứ hai (Inter-annotator Agreement):**
   - Chọn ngẫu nhiên phân tầng **20–30%** tập dữ liệu (20–30 clip, đều cả 3 nhóm độ khó và cả Dev/Test).
   - Người thứ hai gán nhãn độc lập chỉ dựa trên tài liệu này và audio gốc.
   - Tính hệ số đồng thuận **Cohen's Kappa ($\kappa$)** cho `category` và `expected_action`; tính tỷ lệ khớp tuyệt đối (Exact-match %) cho `amount_vnd`, `transaction_type` và `date_status`.
   - Thảo luận giải quyết mọi khác biệt để chốt nhãn cuối cùng và cập nhật làm rõ hướng dẫn nếu cần.
2. **Nếu chỉ có một người gán nhãn chính (Intra-annotator Agreement):**
   - Sau lần gán đầu tiên ít nhất **7 ngày**, chọn ngẫu nhiên phân tầng **30% mẫu (30 clip)**, ẩn toàn bộ nhãn cũ và gán lại độc lập.
   - Tính mức đồng thuận nội bộ người gán (Cohen's Kappa và Exact-match %) giữa Lượt 1 và Lượt 2.
   - Báo cáo trung thực kết quả đồng thuận và nêu rõ hạn chế chỉ có một người gán nhãn trong chương Thảo luận & Hạn chế của luận văn.
