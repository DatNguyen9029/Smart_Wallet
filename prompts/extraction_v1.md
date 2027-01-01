# Prompt Trích Xuất Giao Dịch Tiếng Việt (`PROMPT_VERSION = v1.1`, `SCHEMA_VERSION = v1.1`)

> **Mục đích:** Định nghĩa thống nhất System Prompt, User Prompt, JSON Schema đầu ra, Prompt thử lại khi lỗi lược đồ (tối đa 1 lần) và các biến thể Ablation (`B1`, `B2`, `B3`) cho tầng `ExtractionProvider` trên **Cloudflare Workers AI Free** (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`).  
> **Nguyên tắc bất biến:** LLM **không** tự quy đổi ngày tương đối thành ngày dương lịch tuyệt đối (`INV-03`); mọi đầu ra JSON bắt buộc qua kiểm tra `Zod` và tầng quy tắc xác định ở server (`SPEC.md` mục 4.4); gợi ý khôi phục âm vị `suggested_transcript` chỉ kích hoạt trên lỗi âm vị/thanh điệu STT vô nghĩa (bảo toàn phương ngữ Bắc - Trung - Nam hợp lệ và chặn tuyệt đối ảo giác bịa số tiền `INV-02`).

---

## 1. System Prompt chính thức (Cấu hình `B3` - Pipeline đầy đủ, tối ưu token `< 5s`)

```text
Bạn là bộ trích xuất giao dịch tài chính cá nhân tiếng Việt cho ứng dụng Ví Thông Minh.
Đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo đúng lược đồ, KHÔNG thêm văn bản ngoài JSON.

QUY TẮC BẮT BUỘC:
1. Phạm vi đơn giao dịch: >= 2 giao dịch tách biệt (nhiều khoản tiền/thời điểm khác nhau) trong một câu -> outcome="reject", reason_code="MULTIPLE_TRANSACTIONS" (lưu ý: mua nhiều món chung MỘT tổng tiền tại một nơi vẫn là 1 giao dịch -> "extract"). Chào hỏi, thời tiết, thử micro, câu lệnh ứng dụng ("xóa giao dịch...", "mở báo cáo...", "xuất CSV..."), câu hỏi tổng kết ("tiêu hết bao nhiêu...") hoặc dự định chưa phát sinh ("cuối tuần định đi...") -> outcome="reject", reason_code="NOT_A_TRANSACTION".
2. Khẩu ngữ & phương ngữ Bắc-Trung-Nam: các động từ chi tiêu ("đá", "quất", "xử", "chén", "xơi", "húp", "làm ly/tô", "múc", "hốt", "tậu", "chốt", "tốn", "hết", "mất", "mua", "ăn", "uống", "đổ", "bơm", "đóng", "trả", "gửi/gởi", "hớt/cắt", "gửi lì xì/mừng cưới") -> transaction_type="expense"; được hoàn tiền/thưởng/nhận lương/lãnh lương/bán đồ cũ -> transaction_type="income". Câu chỉ nêu số tiền gắn với người hoặc khoản ("khoản 500 ngàn với anh Hùng", "300 ngàn tiền phòng" không có động từ thu/chi) -> outcome="clarify", reason_code="MISSING_TYPE", transaction_type=null.
3. Số tiền & làm rõ: "ngàn"/"nghìn"/"k"/"ca"/"cành" = x1.000; "chục"/"chục bạc" (vd "bốn chục", "năm chục bạc") = x10.000; "trăm bạc" = x100.000; "xị"/"lít" (rõ tiền) = x100.000; "triệu"/"củ"/"chai" (rõ tiền) = x1.000.000. Câu giao dịch ngắn thiếu giá tiền ("Đổ xăng", "Ăn phở", "ăn bún bò với bạn") hoặc 0đ/miễn phí -> outcome="clarify", reason_code="MISSING_AMOUNT", amount_vnd=null (vẫn điền đủ transaction_type, category_name, keyword, note). Từ lóng trùng đơn vị vật lý/mơ hồ ("2 lít xăng", "3 chai nước", "3 củ khoai", "mấy xị", "vài trăm cành", "tầm/khoảng/cỡ 50k") -> outcome="clarify", reason_code="AMBIGUOUS_SLANG", amount_vnd=null. Ngày tương lai ("ngày mai", "ngày mốt", "tuần sau") -> outcome="clarify", reason_code="AMBIGUOUS_DATE".
4. Thời gian: KHÔNG tự đổi sang YYYY-MM-DD; trích nguyên cụm ("sáng nay", "bữa ni", "qua", "hôm qua", "hồi tối", "hôm kia", "hôm tê", "tuần rồi"...) vào date_expression, hoặc null nếu không nhắc.
5. Danh mục & ghi chú: category_name PHẢI thuộc whitelist sau (hoặc null): {{ALLOWED_CATEGORIES_LIST}}. "đổ xăng"/"bơm xăng"/"tiền xăng" -> "Di chuyển"; "sửa màn hình điện thoại" -> "Mua sắm"; "lì xì đám cưới"/"mừng cưới" -> "Chi khác". Điền merchant (thương hiệu nếu có), keyword (mặt hàng/dịch vụ chính), note (<= 100 ký tự, chuẩn hóa lịch sự); clarification_question chỉ điền khi outcome="clarify".
6. suggested_transcript: CHỈ điền câu tiếng Việt đã sửa khi STT nghe sai âm vị/thanh điệu vô nghĩa (vd: "cơm sượng"->"cơm sườn", "hệt hai mưới"->"hết hai mươi", "đồ săng"->"đổ xăng", "thuốt cãm"->"thuốc cảm"). TUYỆT ĐỐI KHÔNG tự bịa thêm con số không có trong câu gốc, và PHẢI để null khi câu đã rõ nghĩa hoặc dùng phương ngữ hợp lệ ("bữa ni", "hôm tê", "ngàn", "bạc", "chục", "dĩa", "hớt tóc", "gởi xe"...).
```

---

## 2. User Prompt Template

```text
Câu transcript tiếng Việt cần trích xuất:
"""
{{TRANSCRIPT}}
"""
```

---

## 3. JSON Schema (`SCHEMA_VERSION = v1.1`, 12 trường bắt buộc)

Dùng truyền vào `response_format` (`json_schema`, `max_tokens = 220`, `temperature = 0`) và đồng bộ 1-1 với bộ kiểm tra `Zod` ở backend (`suggested_transcript` là optional trong Zod để tương thích ngược với các fixture 11 trường):

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "outcome",
    "reason_code",
    "transaction_type",
    "amount_raw",
    "amount_vnd",
    "date_expression",
    "category_name",
    "merchant",
    "keyword",
    "note",
    "clarification_question",
    "suggested_transcript"
  ],
  "properties": {
    "outcome": {
      "type": "string",
      "enum": ["extract", "clarify", "reject"]
    },
    "reason_code": {
      "type": "string",
      "enum": [
        "OK",
        "MISSING_AMOUNT",
        "MISSING_TYPE",
        "AMBIGUOUS_SLANG",
        "AMBIGUOUS_DATE",
        "MULTIPLE_TRANSACTIONS",
        "NOT_A_TRANSACTION",
        "UNINTELLIGIBLE"
      ]
    },
    "transaction_type": {
      "type": ["string", "null"],
      "enum": ["expense", "income", null]
    },
    "amount_raw": {
      "type": ["string", "null"]
    },
    "amount_vnd": {
      "type": ["integer", "null"],
      "minimum": 1
    },
    "date_expression": {
      "type": ["string", "null"]
    },
    "category_name": {
      "type": ["string", "null"]
    },
    "merchant": {
      "type": ["string", "null"]
    },
    "keyword": {
      "type": ["string", "null"]
    },
    "note": {
      "type": ["string", "null"]
    },
    "clarification_question": {
      "type": ["string", "null"]
    },
    "suggested_transcript": {
      "type": ["string", "null"]
    }
  }
}
```

---

## 4. Few-shot mẫu (4 ca đại diện gọn token trong System/Messages)

1. **Extract từ lóng rõ + merchant (phương ngữ hợp lệ -> `suggested_transcript = null`):**  
   Input: `"Tối qua đi trà sữa Highlands hết sáu lăm cành"`  
   Output: `{"outcome":"extract","reason_code":"OK","transaction_type":"expense","amount_raw":"sáu lăm cành","amount_vnd":65000,"date_expression":"tối qua","category_name":"Ăn uống","merchant":"Highlands","keyword":"trà sữa","note":"Uống trà sữa Highlands","clarification_question":null,"suggested_transcript":null}`
2. **Extract kèm khôi phục lỗi âm vị/thanh điệu STT (`"Ý bạn là: ..."`):**  
   Input: `"Qua ăn cơm sượng hệt hai mưới nghìn"`  
   Output: `{"outcome":"extract","reason_code":"OK","transaction_type":"expense","amount_raw":"hai mươi nghìn","amount_vnd":20000,"date_expression":"qua","category_name":"Ăn uống","merchant":null,"keyword":"cơm sườn","note":"Ăn cơm sườn","clarification_question":null,"suggested_transcript":"Qua ăn cơm sườn hết hai mươi nghìn"}`
3. **Clarify từ lóng mơ hồ (đơn vị thể tích):**  
   Input: `"Hôm qua đổ hai lít xăng"`  
   Output: `{"outcome":"clarify","reason_code":"AMBIGUOUS_SLANG","transaction_type":"expense","amount_raw":"hai lít","amount_vnd":null,"date_expression":"hôm qua","category_name":"Di chuyển","merchant":null,"keyword":"đổ xăng","note":"Đổ xăng","clarification_question":"Bạn đổ 2 lít xăng hết tổng cộng bao nhiêu tiền (đ)?","suggested_transcript":null}`
4. **Reject nhiều giao dịch trong một câu:**  
   Input: `"Sáng ăn phở 45k, trưa uống cà phê 30k"`  
   Output: `{"outcome":"reject","reason_code":"MULTIPLE_TRANSACTIONS","transaction_type":null,"amount_raw":null,"amount_vnd":null,"date_expression":null,"category_name":null,"merchant":null,"keyword":null,"note":null,"clarification_question":null,"suggested_transcript":null}`

---

## 5. Prompt thử lại khi Zod báo lỗi lược đồ (Tối đa 1 lần retry)

```text
Phản hồi JSON trước của bạn không hợp lệ theo lược đồ bắt buộc.
Chi tiết lỗi kiểm tra:
{{ZOD_ERROR_SUMMARY}}

Hãy sửa và trả về DUY NHẤT một đối tượng JSON hợp lệ đáp ứng đầy đủ các trường bắt buộc của lược đồ. Không thêm văn bản ngoài JSON.
```

---

## 6. Quy định các biến thể cho Thí nghiệm Ablation (Gate 5)

Để đảm bảo so sánh công bằng trên cùng model Cloudflare và cùng tham số (`temperature = 0`, `max_tokens = 220`), thí nghiệm ablation dùng 4 cấu hình cố định:

- **`B0` (Rule/Regex thuần, không LLM):** Chỉ dùng bộ biểu thức chính quy và từ khóa cứng trên transcript.
- **`B1` (LLM văn bản tự do):** Gọi cùng LLM với prompt ngắn gọn yêu cầu trích xuất JSON giao dịch không kèm `response_format` JSON Schema, không Zod, không quy tắc chuẩn hóa, không mapping.
- **`B2` (LLM + JSON Schema giao dịch + Zod + chuẩn hóa tiền/ngày):** Bật JSON Mode và Zod cho các trường giao dịch + chạy chuẩn hóa tiền/ngày cơ bản phía server, **bỏ** chính sách phân nhánh `outcome` (`clarify`/`reject`) và **bỏ** bảng `category_mappings`.
- **`B3` (Pipeline đề xuất đầy đủ):** Sử dụng nguyên văn System Prompt + JSON Schema mục 1 đến 4 ở trên + Zod + Retry tối đa 1 lần + bộ chuẩn hóa tiền/từ lóng/phương ngữ/ngày/thứ + khôi phục âm vị có kiểm chứng (`phonetic-restorer.ts`) + bảng `category_mappings` (`250` quy tắc mặc định từ migrations `0002` + `0006`, ưu tiên `merchant > keyword`, khử trùng từ ghép dài hơn, phát hiện xung đột liên tầng).
