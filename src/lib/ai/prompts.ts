import type { WhitelistCategory } from "@/lib/rules/category-mapper";

/**
 * Prompt, JSON Schema và Few-shot mẫu đồng bộ 1-1 với prompts/extraction_v1.md
 * (PROMPT_VERSION = v1.0, SCHEMA_VERSION = v1.0).
 */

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
    "Đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo đúng lược đồ yêu cầu, KHÔNG thêm giải thích hay markdown ngoài JSON.",
    "",
    "QUY TẮC BẮT BUỘC:",
    '1. Chỉ xử lý MỘT giao dịch trong một câu: >= 2 giao dịch -> outcome="reject", reason_code="MULTIPLE_TRANSACTIONS". Không phải giao dịch -> outcome="reject", reason_code="NOT_A_TRANSACTION".',
    '2. Nhận diện khẩu ngữ chi tiêu tiếng Việt: các động từ "đá", "quất", "xử", "chén", "xơi", "húp", "chiến", "làm ly", "làm tô", "múc", "hốt", "tậu", "rinh", "chốt đơn", "tốn", "hết", "mất", "mua", "ăn", "uống", "đổ", "đóng", "trả" -> transaction_type="expense"; "cafe"/"càfe"/"cà phê" -> danh mục "Ăn uống". Thiếu số tiền hoặc 0đ/miễn phí -> outcome="clarify", reason_code="MISSING_AMOUNT", amount_vnd=null. Chỉ gắn MISSING_TYPE khi hoàn toàn không rõ thu hay chi. Từ lóng mơ hồ/trùng đơn vị vật lý ("2 lít xăng", "3 chai nước", "2 củ khoai", "mấy xị", "vài trăm cành") -> outcome="clarify", reason_code="AMBIGUOUS_SLANG", amount_vnd=null. Ngày tương lai ("ngày mai", "tuần sau") -> outcome="clarify", reason_code="AMBIGUOUS_DATE".',
    '3. Số tiền tiếng Việt: "ngàn"/"nghìn"/"k"/"cành" = x1.000; "xị"/"lít" (rõ ngữ cảnh tiền) = x100.000; "triệu"/"củ"/"chai" (rõ ngữ cảnh tiền) = x1.000.000; "bốn lăm ngàn" = 45000; "sáu lăm cành" = 65000. Giữ nguyên cụm gốc vào amount_raw.',
    "4. KHÔNG tự quy đổi ngày tương đối sang YYYY-MM-DD; chỉ trích nguyên cụm vào date_expression (hoặc null nếu không nhắc).",
    `5. category_name PHẢI thuộc danh sách whitelist sau (hoặc null): ${categoryList}.`,
    '6. merchant là tên thương hiệu/cửa hàng rõ ràng (nếu có); keyword là từ khóa mặt hàng/dịch vụ; note <= 100 ký tự và PHẢI chuẩn hóa động từ lóng thành ghi chú lịch sự, tự nhiên (vd: "đá tô phở" -> "Ăn phở", "quất ly cafe" -> "Uống cà phê", "chén cơm tấm" -> "Ăn cơm tấm", "múc đôi giày" -> "Mua đôi giày"); clarification_question chỉ điền khi outcome="clarify".',
  ].join("\n");
}

export const EXTRACTION_FEW_SHOT_MESSAGES: Array<{
  role: "user" | "assistant";
  content: string;
}> = [
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nSáng nay ăn phở bò bốn lăm ngàn\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "extract",
      reason_code: "OK",
      transaction_type: "expense",
      amount_raw: "bốn lăm ngàn",
      amount_vnd: 45000,
      date_expression: "sáng nay",
      category_name: "Ăn uống",
      merchant: null,
      keyword: "phở bò",
      note: "Ăn phở bò sáng",
      clarification_question: null,
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nSáng nay đá tô phở hết 25 cành\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "extract",
      reason_code: "OK",
      transaction_type: "expense",
      amount_raw: "25 cành",
      amount_vnd: 25000,
      date_expression: "sáng nay",
      category_name: "Ăn uống",
      merchant: null,
      keyword: "phở",
      note: "Ăn phở sáng",
      clarification_question: null,
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nTối qua đi trà sữa Highlands hết sáu lăm cành\n"""',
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
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nTuần rồi đóng tiền wifi hai trăm hai mươi ngàn\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "extract",
      reason_code: "OK",
      transaction_type: "expense",
      amount_raw: "hai trăm hai mươi ngàn",
      amount_vnd: 220000,
      date_expression: "tuần rồi",
      category_name: "Hóa đơn & Tiện ích",
      merchant: null,
      keyword: "wifi",
      note: "Đóng tiền wifi",
      clarification_question: null,
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nSáng nay ăn bún bò với bạn\n"""',
  },
  {
    role: "assistant",
    content: JSON.stringify({
      outcome: "clarify",
      reason_code: "MISSING_AMOUNT",
      transaction_type: "expense",
      amount_raw: null,
      amount_vnd: null,
      date_expression: "sáng nay",
      category_name: "Ăn uống",
      merchant: null,
      keyword: "bún bò",
      note: "Ăn bún bò với bạn",
      clarification_question: "Giao dịch ăn bún bò hết bao nhiêu tiền?",
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nHôm qua đổ hai lít xăng\n"""',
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
        "Bạn đổ 2 lít xăng hết tổng cộng bao nhiêu tiền VND?",
    }),
  },
  {
    role: "user",
    content: 'Câu transcript tiếng Việt cần trích xuất:\n"""\nSáng ăn phở 45k, trưa uống cà phê 30k\n"""',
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
