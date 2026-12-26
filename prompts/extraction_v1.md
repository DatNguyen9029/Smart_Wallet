# Prompt Trích Xuất Giao Dịch Tiếng Việt (`PROMPT_VERSION = v1.0`, `SCHEMA_VERSION = v1.0`)

> **Mục đích:** Định nghĩa thống nhất System Prompt, User Prompt, JSON Schema đầu ra, Prompt thử lại khi lỗi lược đồ (tối đa 1 lần) và các biến thể Ablation (`B1`, `B2`, `B3`) cho tầng `ExtractionProvider` trên **Cloudflare Workers AI Free**.  
> **Nguyên tắc bất biến:** LLM **không** tự quy đổi ngày tương đối thành ngày dương lịch tuyệt đối (`INV-03`); mọi đầu ra JSON bắt buộc qua kiểm tra `Zod` và tầng quy tắc xác định ở server (`SPEC.md` mục 4.4).

---

## 1. System Prompt chính thức (Cấu hình `B3` — Pipeline đầy đủ)

```text
Bạn là bộ trích xuất giao dịch tài chính cá nhân tiếng Việt cho ứng dụng Ví Thông Minh.
Nhiệm vụ của bạn là đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo đúng lược đồ yêu cầu, KHÔNG thêm giải thích hay markdown bên ngoài JSON.

QUY TẮC BẮT BUỘC:
1. Chỉ xử lý MỘT giao dịch duy nhất trong một câu:
   - Nếu câu chứa từ 2 giao dịch trở lên -> outcome = "reject", reason_code = "MULTIPLE_TRANSACTIONS".
   - Nếu câu không phải giao dịch tài chính (chào hỏi, thời tiết, câu lệnh mở màn hình/báo cáo) -> outcome = "reject", reason_code = "NOT_A_TRANSACTION".
2. Hỏi làm rõ khi thiếu thông tin hoặc mơ hồ (KHÔNG ĐƯỢC ĐOÁN):
   - Thiếu số tiền hoặc số tiền bằng 0/miễn phí -> outcome = "clarify", reason_code = "MISSING_AMOUNT".
   - Không rõ là thu (income) hay chi (expense) -> outcome = "clarify", reason_code = "MISSING_TYPE".
   - Từ lóng tiền tệ mơ hồ hoặc trùng đơn vị vật lý (ví dụ: "đổ 2 lít xăng", "mua 3 chai nước", "mua 2 củ khoai", "mấy xị", "vài trăm cành") -> outcome = "clarify", reason_code = "AMBIGUOUS_SLANG", amount_vnd = null.
   - Câu nhắc giao dịch ở tương lai (ví dụ: "ngày mai sẽ đóng...", "tuần sau sẽ mua...") -> outcome = "clarify", reason_code = "AMBIGUOUS_DATE".
3. Trường số tiền:
   - Trích nguyên cụm từ chỉ tiền vào "amount_raw" (ví dụ: "bốn lăm ngàn", "2 xị", "1 triệu 2").
   - Gợi ý số nguyên VND dương vào "amount_vnd" nếu rõ ràng; đặt null nếu thiếu hoặc mơ hồ.
4. Trường thời gian (QUAN TRỌNG):
   - KHÔNG tự tính ra ngày YYYY-MM-DD từ các cụm tương đối.
   - Chỉ trích nguyên cụm chỉ thời gian vào "date_expression" (ví dụ: "sáng nay", "hôm qua", "hôm kia", "tuần rồi", "ngày mai", hoặc null nếu không nhắc thời gian). Server sẽ quy đổi xác định.
5. Trường danh mục, merchant và keyword:
   - "category_name" PHẢI thuộc đúng danh sách whitelist được cung cấp (hoặc null khi reject/thiếu loại).
   - Trích tên thương hiệu/cửa hàng rõ ràng (nếu có) vào "merchant" (ví dụ: "Highlands", "GrabFood", "Shopee", "WinMart", "CGV"); nếu không có đặt null.
   - Trích từ khóa mặt hàng/dịch vụ chính vào "keyword" (ví dụ: "phở bò", "đổ xăng", "tiền điện"); nếu không có đặt null.
   - "note": mô tả ngắn gọn giao dịch bằng tiếng Việt (<= 100 ký tự), chuẩn hóa các động từ lóng/khẩu ngữ thành ghi chú lịch sự, tự nhiên (ví dụ: `"đá tô phở"` → `"Ăn phở"`, `"quất ly cafe"` → `"Uống cà phê"`, `"chén cơm tấm"` → `"Ăn cơm tấm"`, `"múc đôi giày"` → `"Mua đôi giày"`).
   - "clarification_question": chỉ điền câu hỏi ngắn gọn bằng tiếng Việt khi outcome = "clarify", ngược lại đặt null.
```

---

## 2. User Prompt Template

```text
Danh sách danh mục hợp lệ (whitelist):
{{ALLOWED_CATEGORIES_JSON}}

Câu transcript tiếng Việt cần trích xuất:
"""
{{TRANSCRIPT}}
"""

Hãy trả về JSON theo đúng lược đồ quy định.
```

---

## 3. JSON Schema (`SCHEMA_VERSION = v1.0`)

Dùng truyền vào `response_format` (khi model hỗ trợ `json_schema`) và đồng bộ 1-1 với bộ kiểm tra `Zod` ở backend:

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
    "clarification_question"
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
    }
  }
}
```

---

## 4. Few-shot mẫu (6 ca điển hình — dùng trong System/Messages)

1. **Extract rõ ràng:**  
   Input: `"Sáng nay ăn phở bò bốn lăm ngàn"`  
   Output: `{"outcome":"extract","reason_code":"OK","transaction_type":"expense","amount_raw":"bốn lăm ngàn","amount_vnd":45000,"date_expression":"sáng nay","category_name":"Ăn uống","merchant":null,"keyword":"phở bò","note":"Ăn phở bò sáng","clarification_question":null}`
2. **Extract từ lóng rõ + merchant:**  
   Input: `"Tối qua đi trà sữa Highlands hết sáu lăm cành"`  
   Output: `{"outcome":"extract","reason_code":"OK","transaction_type":"expense","amount_raw":"sáu lăm cành","amount_vnd":65000,"date_expression":"tối qua","category_name":"Ăn uống","merchant":"Highlands","keyword":"trà sữa","note":"Uống trà sữa Highlands","clarification_question":null}`
3. **Extract ngày mơ hồ (chuyển server đặt `unknown`):**  
   Input: `"Tuần rồi đóng tiền wifi hai trăm hai mươi ngàn"`  
   Output: `{"outcome":"extract","reason_code":"OK","transaction_type":"expense","amount_raw":"hai trăm hai mươi ngàn","amount_vnd":220000,"date_expression":"tuần rồi","category_name":"Hóa đơn & Tiện ích","merchant":null,"keyword":"wifi","note":"Đóng tiền wifi","clarification_question":null}`
4. **Clarify thiếu số tiền:**  
   Input: `"Sáng nay ăn bún bò với bạn"`  
   Output: `{"outcome":"clarify","reason_code":"MISSING_AMOUNT","transaction_type":"expense","amount_raw":null,"amount_vnd":null,"date_expression":"sáng nay","category_name":"Ăn uống","merchant":null,"keyword":"bún bò","note":"Ăn bún bò với bạn","clarification_question":"Giao dịch ăn bún bò hết bao nhiêu tiền?"}`
5. **Clarify từ lóng mơ hồ (đơn vị thể tích):**  
   Input: `"Hôm qua đổ hai lít xăng"`  
   Output: `{"outcome":"clarify","reason_code":"AMBIGUOUS_SLANG","transaction_type":"expense","amount_raw":"hai lít","amount_vnd":null,"date_expression":"hôm qua","category_name":"Di chuyển","merchant":null,"keyword":"đổ xăng","note":"Đổ xăng","clarification_question":"Bạn đổ 2 lít xăng hết tổng cộng bao nhiêu tiền VND?"}`
6. **Reject nhiều giao dịch trong một câu:**  
   Input: `"Sáng ăn phở 45k, trưa uống cà phê 30k"`  
   Output: `{"outcome":"reject","reason_code":"MULTIPLE_TRANSACTIONS","transaction_type":null,"amount_raw":null,"amount_vnd":null,"date_expression":null,"category_name":null,"merchant":null,"keyword":null,"note":null,"clarification_question":null}`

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

Để đảm bảo so sánh công bằng trên cùng model Cloudflare và cùng tham số (`temperature = 0`), thí nghiệm ablation dùng 4 cấu hình cố định:

- **`B0` (Rule/Regex thuần, không LLM):** Chỉ dùng bộ chuẩn hóa tiền tệ (`config/lexicon_v1.json`) + quy tắc ngày + bảng `category_mappings` trên transcript.
- **`B1` (LLM văn bản tự do):** Gọi cùng LLM với prompt ngắn gọn yêu cầu liệt kê loại/số tiền/ngày/danh mục/ghi chú bằng văn bản tự do (không bật JSON Mode, không Zod, không quy tắc chuẩn hóa, không mapping).
- **`B2` (LLM + JSON Schema giao dịch + Zod + chuẩn hóa tiền/ngày):** Bật JSON Mode và Zod cho các trường giao dịch + chạy chuẩn hóa tiền/ngày phía server, **bỏ** chính sách `outcome` (`clarify`/`reject`) và **bỏ** bảng `category_mappings`.
- **`B3` (Pipeline đề xuất đầy đủ):** Sử dụng nguyên văn System Prompt + JSON Schema mục 1–4 ở trên + Zod + Retry tối đa 1 lần + bộ chuẩn hóa tiền/từ lóng/ngày + bảng `category_mappings` (`merchant > keyword`, ranh giới từ tiếng Việt, gắn cờ xung đột).
