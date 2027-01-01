import type { WhitelistCategory } from "../rules/category-mapper.ts";

/**
 * Prompt, JSON Schema và 4 Few-shot cốt lõi đồng bộ 1-1 với prompts/extraction_v1.md
 * (PROMPT_VERSION = v1.1, SCHEMA_VERSION = v1.1).
 * Đã tối ưu độ gọn token (4 few-shots, max_tokens = 220) để giảm độ trễ LLM < 5s và tích hợp `suggested_transcript`
 * cho khôi phục lỗi âm vị/thanh điệu STT ("Ý bạn là: ...").
 */

export const EXTRACTION_MAX_OUTPUT_TOKENS = 220;

export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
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
    "suggested_transcript",
  ],
  properties: {
    outcome: {
      type: "string",
      enum: ["extract", "clarify", "reject"],
    },
    reason_code: {
      type: "string",
      enum: [
        "OK",
        "MISSING_AMOUNT",
        "MISSING_TYPE",
        "AMBIGUOUS_SLANG",
        "AMBIGUOUS_DATE",
        "MULTIPLE_TRANSACTIONS",
        "NOT_A_TRANSACTION",
        "UNINTELLIGIBLE",
      ],
    },
    transaction_type: {
      type: ["string", "null"],
      enum: ["expense", "income", null],
    },
    amount_raw: { type: ["string", "null"] },
    amount_vnd: { type: ["integer", "null"], minimum: 1 },
    date_expression: { type: ["string", "null"] },
    category_name: { type: ["string", "null"] },
    merchant: { type: ["string", "null"] },
    keyword: { type: ["string", "null"] },
    note: { type: ["string", "null"] },
    clarification_question: { type: ["string", "null"] },
    suggested_transcript: { type: ["string", "null"] },
  },
} as const;

export function buildSystemPrompt(
  allowedCategories: WhitelistCategory[]
): string {
  const categoryList = allowedCategories
    .map((c) => `${c.name} (${c.type})`)
    .join(", ");

  return [
    "Bạn là bộ trích xuất giao dịch tài chính cá nhân tiếng Việt cho ứng dụng Ví Thông Minh.",
    "Đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo đúng lược đồ, KHÔNG thêm văn bản ngoài JSON.",
    "",
    "QUY TẮC BẮT BUỘC:",
    '1. Phạm vi đơn giao dịch: >= 2 giao dịch tách biệt (nhiều khoản tiền/thời điểm khác nhau) trong một câu -> outcome="reject", reason_code="MULTIPLE_TRANSACTIONS" (lưu ý: mua nhiều món chung MỘT tổng tiền tại một nơi vẫn là 1 giao dịch -> "extract"). Chào hỏi, thời tiết, thử micro, câu lệnh ứng dụng ("xóa giao dịch...", "mở báo cáo...", "xuất CSV..."), câu hỏi tổng kết ("tiêu hết bao nhiêu...") hoặc dự định chưa phát sinh ("cuối tuần định đi...") -> outcome="reject", reason_code="NOT_A_TRANSACTION".',
    '2. Khẩu ngữ & phương ngữ Bắc-Trung-Nam: các động từ chi tiêu ("đá", "quất", "xử", "chén", "xơi", "húp", "làm ly/tô", "múc", "hốt", "tậu", "chốt", "tốn", "hết", "mất", "mua", "ăn", "uống", "đổ", "bơm", "đóng", "trả", "gửi/gởi", "hớt/cắt", "gửi lì xì/mừng cưới") -> transaction_type="expense"; được hoàn tiền/thưởng/nhận lương/lãnh lương/bán đồ cũ -> transaction_type="income". Câu chỉ nêu số tiền gắn với người hoặc khoản ("khoản 500 ngàn với anh Hùng", "300 ngàn tiền phòng" không có động từ thu/chi) -> outcome="clarify", reason_code="MISSING_TYPE", transaction_type=null.',
    '3. Số tiền & làm rõ: "ngàn"/"nghìn"/"k"/"ca"/"cành" = x1.000; "chục"/"chục bạc" (vd "bốn chục", "năm chục bạc") = x10.000; "trăm bạc" = x100.000; "xị"/"lít" (rõ tiền) = x100.000; "triệu"/"củ"/"chai" (rõ tiền) = x1.000.000. Câu giao dịch ngắn thiếu giá tiền ("Đổ xăng", "Ăn phở", "ăn bún bò với bạn") hoặc 0đ/miễn phí -> outcome="clarify", reason_code="MISSING_AMOUNT", amount_vnd=null (vẫn điền đủ transaction_type, category_name, keyword, note). Từ lóng trùng đơn vị vật lý/mơ hồ ("2 lít xăng", "3 chai nước", "3 củ khoai", "mấy xị", "vài trăm cành", "tầm/khoảng/cỡ 50k") -> outcome="clarify", reason_code="AMBIGUOUS_SLANG", amount_vnd=null. Ngày tương lai ("ngày mai", "ngày mốt", "tuần sau") -> outcome="clarify", reason_code="AMBIGUOUS_DATE".',
    '4. Thời gian: KHÔNG tự đổi sang YYYY-MM-DD; trích nguyên cụm ("sáng nay", "bữa ni", "qua", "hôm qua", "hồi tối", "hôm kia", "hôm tê", "tuần rồi"...) vào date_expression, hoặc null nếu không nhắc.',
    `5. Danh mục & ghi chú: category_name PHẢI thuộc whitelist sau (hoặc null): ${categoryList}. "đổ xăng"/"bơm xăng"/"tiền xăng" -> "Di chuyển"; "sửa màn hình điện thoại" -> "Mua sắm"; "lì xì đám cưới"/"mừng cưới" -> "Chi khác". Điền merchant (thương hiệu nếu có), keyword (mặt hàng/dịch vụ chính), note (<= 100 ký tự, chuẩn hóa lịch sự); clarification_question chỉ điền khi outcome="clarify".`,
    '6. suggested_transcript: CHỈ điền câu tiếng Việt đã sửa khi STT nghe sai âm vị/thanh điệu vô nghĩa (vd: "cơm sượng"->"cơm sườn", "hệt hai mưới"->"hết hai mươi", "đồ săng"->"đổ xăng", "thuốt cãm"->"thuốc cảm"). TUYỆT ĐỐI KHÔNG tự bịa thêm con số không có trong câu gốc, và PHẢI để null khi câu đã rõ nghĩa hoặc dùng phương ngữ hợp lệ ("bữa ni", "hôm tê", "ngàn", "bạc", "chục", "dĩa", "hớt tóc", "gởi xe"...).',
  ].join("\n");
}

export const EXTRACTION_FEW_SHOT_MESSAGES: Array<{
  role: "user" | "assistant";
  content: string;
}> = [
  {
    role: "user",
    content:
      'Câu transcript tiếng Việt cần trích xuất:\n"""\nTối qua đi trà sữa Highlands hết sáu lăm cành\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "extract",
      reason_code: "OK",
      transaction_type: "expense",
      amount_raw: "sáu lăm cành",
      amount_vnd: 65000,
      date_expression: "tối qua",
      category_name: "Ăn uống",
      merchant: "Highlands",
      keyword: "trà sữa",
      note: "Uống trà sữa Highlands",
      clarification_question: null,
      suggested_transcript: null,
    }),
  },
  {
    role: "user",
    content:
      'Câu transcript tiếng Việt cần trích xuất:\n"""\nQua ăn cơm sượng hệt hai mưới nghìn\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "extract",
      reason_code: "OK",
      transaction_type: "expense",
      amount_raw: "hai mươi nghìn",
      amount_vnd: 20000,
      date_expression: "qua",
      category_name: "Ăn uống",
      merchant: null,
      keyword: "cơm sườn",
      note: "Ăn cơm sườn",
      clarification_question: null,
      suggested_transcript: "Qua ăn cơm sườn hết hai mươi nghìn",
    }),
  },
  {
    role: "user",
    content:
      'Câu transcript tiếng Việt cần trích xuất:\n"""\nHôm qua đổ hai lít xăng\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "clarify",
      reason_code: "AMBIGUOUS_SLANG",
      transaction_type: "expense",
      amount_raw: "hai lít",
      amount_vnd: null,
      date_expression: "hôm qua",
      category_name: "Di chuyển",
      merchant: null,
      keyword: "đổ xăng",
      note: "Đổ xăng",
      clarification_question:
        "Bạn đổ 2 lít xăng hết tổng cộng bao nhiêu tiền (đ)?",
      suggested_transcript: null,
    }),
  },
  {
    role: "user",
    content:
      'Câu transcript tiếng Việt cần trích xuất:\n"""\nSáng ăn phở 45k, trưa uống cà phê 30k\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "reject",
      reason_code: "MULTIPLE_TRANSACTIONS",
      transaction_type: null,
      amount_raw: null,
      amount_vnd: null,
      date_expression: null,
      category_name: null,
      merchant: null,
      keyword: null,
      note: null,
      clarification_question: null,
      suggested_transcript: null,
    }),
  },
];

export function buildUserPrompt(transcript: string): string {
  return `Câu transcript tiếng Việt cần trích xuất:\n"""\n${transcript}\n"""`;
}

export function buildRetryPrompt(zodErrorSummary: string): string {
  return [
    "Phản hồi JSON trước của bạn không hợp lệ theo lược đồ bắt buộc.",
    "Chi tiết lỗi kiểm tra:",
    zodErrorSummary.slice(0, 400),
    "Hãy sửa và trả về DUY NHẤT một đối tượng JSON hợp lệ đáp ứng đầy đủ các trường bắt buộc của lược đồ. Không thêm văn bản ngoài JSON.",
  ].join("\n");
}
