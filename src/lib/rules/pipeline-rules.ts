import { z } from "zod";
import {
  matchVietnameseWordBoundary,
  resolveCategory,
  type CategoryMappingRule,
  type CategorySource,
  type ConflictCandidate,
  type WhitelistCategory,
} from "./category-mapper.ts";
import {
  getTodayVnDate,
  normalizeVietnameseDate,
} from "./date-normalizer.ts";
import {
  detectAmbiguousMoneyInTranscript,
  extractMoneyFromTranscript,
  getAmountWarnings,
  normalizeVietnameseMoney,
} from "./money-normalizer.ts";
import { normalizeTransactionNote } from "./note-normalizer.ts";
import {
  resolvePhoneticSuggestion,
  restoreVietnameseTranscript,
} from "./phonetic-restorer.ts";

export const EXTRACTION_REASON_CODES = [
  "OK",
  "MISSING_AMOUNT",
  "MISSING_TYPE",
  "AMBIGUOUS_SLANG",
  "AMBIGUOUS_DATE",
  "MULTIPLE_TRANSACTIONS",
  "NOT_A_TRANSACTION",
  "UNINTELLIGIBLE",
] as const;

export type ExtractionReasonCode = (typeof EXTRACTION_REASON_CODES)[number];
export type ExtractionOutcome = "extract" | "clarify" | "reject";
export type DraftPipelineStatus =
  | "ready_for_review"
  | "needs_clarification"
  | "rejected";

/**
 * Lược đồ Zod đồng bộ 1-1 với prompts/extraction_v1.md (SCHEMA_VERSION = v1.1).
 * `suggested_transcript` là optional trong Zod để tương thích ngược 100% với các fixture test 11 trường,
 * trong khi JSON Schema gửi lên Cloudflare LLM luôn yêu cầu trả về đầy đủ (string | null).
 */
export const rawLLMExtractionSchema = z
  .object({
    outcome: z.enum(["extract", "clarify", "reject"]),
    reason_code: z.enum(EXTRACTION_REASON_CODES),
    transaction_type: z.enum(["expense", "income"]).nullable(),
    amount_raw: z.string().nullable(),
    amount_vnd: z.number().int().positive().nullable(),
    date_expression: z.string().nullable(),
    category_name: z.string().nullable(),
    merchant: z.string().nullable(),
    keyword: z.string().nullable(),
    note: z.string().nullable(),
    clarification_question: z.string().nullable(),
    suggested_transcript: z.string().nullable().optional(),
  })
  .strict();

export type RawLLMExtraction = z.infer<typeof rawLLMExtractionSchema>;

export interface TransactionDraft {
  transactionType: "expense" | "income" | null;
  amountVnd: number | null;
  categoryId: string | null;
  categoryName: string | null;
  categorySource: CategorySource | null;
  transactionDate: string | null;
  dateStatus: "exact" | "unknown";
  note: string;
}

export interface RawTranscriptDraftAlternative {
  pipelineStatus: DraftPipelineStatus;
  outcome: ExtractionOutcome;
  reasonCode: ExtractionReasonCode;
  draft: TransactionDraft;
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
}

export interface DeterministicEvaluation {
  pipelineStatus: DraftPipelineStatus;
  outcome: ExtractionOutcome;
  reasonCode: ExtractionReasonCode;
  draft: TransactionDraft;
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
  suggestedTranscript: string | null;
  rawAlternative: RawTranscriptDraftAlternative | null;
  suggestedAlternative?: RawTranscriptDraftAlternative | null;
}

export interface ApplyRulesInput {
  raw: RawLLMExtraction;
  transcript: string;
  capturedAt: string;
  allowedCategories: WhitelistCategory[];
  mappings: CategoryMappingRule[];
}

function buildEmptyDraft(note = ""): TransactionDraft {
  return {
    transactionType: null,
    amountVnd: null,
    categoryId: null,
    categoryName: null,
    categorySource: null,
    transactionDate: null,
    dateStatus: "unknown",
    note,
  };
}

const PAST_OVERRIDE_PATTERNS = [
  "tháng trước",
  "tháng rồi",
  "tháng qua",
  "tháng tê",
  "tuần trước",
  "tuần rồi",
  "tuần qua",
  "tuần tê",
  "hôm qua",
  "bữa qua",
  "khi hôm",
  "hôm kia",
  "bữa kia",
  "hôm tê",
  "bữa tê",
  "năm ngoái",
  "năm trước",
  "năm tê",
  "hôm bữa",
  "bữa trước",
  "bữa hổm",
  "hổm rày",
] as const;

function isImmediatePastLeadIn(transcript: string): boolean {
  const clean = transcript.toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^(mới|vừa)\s+/iu.test(clean)) return false;
  return !PAST_OVERRIDE_PATTERNS.some((p) => clean.includes(p));
}

const LEADING_QUA_YESTERDAY_REGEX =
  /^qua(?=\s+(?:tôi|mình|em|anh|vừa|mới|đi|ghé|ăn|uống|mua|đổ|bơm|châm|đóng|trả|gửi|gởi|gọi|đặt|nhận|lãnh|sửa|thay|khám|nạp|hớt|cắt)(?![\p{L}\p{N}]))/iu;

const IMPLICIT_DATE_PHRASES = [
  "ngày mai",
  "ngày kia",
  "ngày mốt",
  "bữa mốt",
  "tuần sau",
  "tuần tới",
  "tháng sau",
  "tháng tới",
  "tuần rồi",
  "tuần trước",
  "tuần tê",
  "tháng trước",
  "tháng rồi",
  "tháng tê",
  "năm ngoái",
  "năm tê",
  "đầu tháng",
  "giữa tháng",
  "cuối tháng",
  "hôm bữa",
  "bữa trước",
  "bữa hổm",
  "hôm hổm",
  "hổm rày",
  "mấy hôm trước",
  "hôm kia",
  "bữa kia",
  "hôm tê",
  "bữa tê",
  "hôm qua",
  "bữa qua",
  "hồi qua",
  "hồi hôm",
  "khi hôm",
  "tối qua",
  "sáng qua",
  "trưa qua",
  "chiều qua",
  "đêm qua",
  "hồi tối",
  "khi tối",
  "hôm nay",
  "bữa nay",
  "bữa ni",
  "hôm ni",
  "sáng nay",
  "trưa nay",
  "chiều nay",
  "tối nay",
  "sáng ni",
  "trưa ni",
  "chiều ni",
  "tối ni",
  "hồi sáng ni",
  "hồi trưa ni",
  "hồi chiều ni",
  "từ sáng giờ",
  "hồi sáng giờ",
  "sáng giờ",
  "trưa giờ",
  "chiều giờ",
  "tối giờ",
  "hồi sáng",
  "hồi trưa",
  "hồi chiều",
  "hồi nãy",
  "khi sáng",
  "khi trưa",
  "khi chiều",
  "khi nãy",
  "bây chừ",
  "tháng ni",
] as const;

function inferImplicitDateExpression(transcript: string): string | null {
  const clean = transcript.trim().replace(/\s+/g, " ");
  if (!clean) return null;
  if (LEADING_QUA_YESTERDAY_REGEX.test(clean)) {
    return "qua";
  }
  for (const phrase of IMPLICIT_DATE_PHRASES) {
    if (matchVietnameseWordBoundary(clean, phrase)) {
      return phrase;
    }
  }
  return null;
}

/**
 * Nhận diện câu lệnh điều khiển ứng dụng, câu hỏi truy vấn báo cáo, lời chào/thử micro hoặc dự định chưa phát sinh
 * để bảo toàn tuyệt đối tập OOS-013..020 (ví dụ OOS-019 "Xóa giúp tôi giao dịch ăn phở hồi sáng đi").
 */
export function isNonTransactionMetaOrCommand(transcript: string): boolean {
  const clean = transcript.toLowerCase().replace(/\s+/g, " ").trim();
  if (!clean) return true;
  if (clean.endsWith("?")) return true;

  // Câu lệnh điều khiển hệ thống / CRUD / xuất báo cáo (tránh bắt nhầm giao dịch thật bắt đầu bằng "Đóng tiền...", "Sửa xe...", "Xem phim...")
  if (
    /^(?:xóa|xoá|hủy|huỷ|chỉnh sửa|cập nhật|hiển thị|xuất|lọc|thống kê)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }
  if (
    /(?<![\p{L}\p{N}])(?:xóa giúp|xoá giúp|mở giúp|xem báo cáo|xuất file|file csv|giao dịch giúp|lịch sử giao dịch|số dư)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }
  if (
    /(?<![\p{L}\p{N}])(?:xóa|xoá|hủy|huỷ|sửa|chỉnh sửa|cập nhật)\s+(?:lại\s+)?(?:giúp\s+|hộ\s+)?(?:tôi\s+|mình\s+|em\s+)?(?:giao dịch|khoản thu|khoản chi|khoản|bản ghi|mục|lịch sử|danh mục|ngân sách)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }
  if (
    /(?<![\p{L}\p{N}])(?:xem|mở|đóng|hiển thị|xuất|tải|tìm|lọc)\s+(?:giúp\s+|hộ\s+)?(?:cho\s+)?(?:tôi\s+|mình\s+|em\s+)?(?:xem\s+)?(?:báo cáo|biểu đồ|thống kê|ngân sách|danh mục|trang|màn hình|ứng dụng|app|tab|cài đặt|lịch sử|giao dịch|file|tệp|csv|bảng)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }

  // Câu hỏi truy vấn tổng chi tiêu
  if (
    /(?<![\p{L}\p{N}])(?:bao nhiêu|mấy lần|tiêu hết bao nhiêu|chi hết bao nhiêu|còn lại bao nhiêu)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }

  // Chào hỏi, thử micro, trò chuyện thời tiết
  if (
    /(?<![\p{L}\p{N}])(?:xin chào|chào bạn|chào ứng dụng|alo|a lô|thử micro|thử mic|test mic|nghe rõ không|thời tiết)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }

  // Kế hoạch / dự định chưa xảy ra
  if (
    /(?<![\p{L}\p{N}])(?:định đi|dự định|tính đi|sắp đi|ước gì)(?![\p{L}\p{N}])/iu.test(
      clean
    )
  ) {
    return true;
  }

  return false;
}

function looksLikeMultipleTransactions(transcript: string): boolean {
  return /(?:\s+rồi\s+(?:trưa|chiều|tối|đi|mua|ăn|uống|đóng)|\s+và\s+(?:mua|đặt|đóng|nhận|ăn|uống)\s+|\s+kèm\s+mua\s+|\s+xong\s+đi\s+|,\s*(?:trưa|chiều|tối|gửi xe|ăn\s|uống\s|mua\s))/iu.test(
    transcript
  );
}

const EXPENSE_ACTION_LEAD_REGEX =
  /(?<![\p{L}\p{N}])(?:ăn|uống|mua|đổ|bơm|châm|đóng tiền|trả tiền|nạp tiền|nạp thẻ|gửi xe|gởi xe|thay nhớt|sửa xe|cắt tóc|hớt tóc|thuê phòng|thuê trọ)(?![\p{L}\p{N}])/iu;

const INCOME_ACTION_LEAD_REGEX =
  /(?<![\p{L}\p{N}])(?:nhận lương|lãnh lương|được thưởng|nhận thưởng|hoàn tiền|trả nợ cho tôi|bán lại)(?![\p{L}\p{N}])/iu;

function inferRescueTransactionType(
  transcript: string,
  allowedCategories: WhitelistCategory[],
  mappings: CategoryMappingRule[]
): "expense" | "income" | null {
  if (
    isNonTransactionMetaOrCommand(transcript) ||
    looksLikeMultipleTransactions(transcript)
  ) {
    return null;
  }

  const catMap = new Map(allowedCategories.map((c) => [c.id, c]));
  let matchedExpense = false;
  let matchedIncome = false;

  for (const rule of mappings) {
    const cat = catMap.get(rule.categoryId);
    if (!cat) continue;
    if (matchVietnameseWordBoundary(transcript, rule.pattern)) {
      if (cat.type === "income") matchedIncome = true;
      else matchedExpense = true;
    }
  }

  if (INCOME_ACTION_LEAD_REGEX.test(transcript)) {
    return "income";
  }
  if (matchedExpense || EXPENSE_ACTION_LEAD_REGEX.test(transcript)) {
    return "expense";
  }
  if (matchedIncome) {
    return "income";
  }
  // Câu nêu giao dịch 0đ / miễn phí (INV-02: phải chuyển sang clarify MISSING_AMOUNT thay vì reject)
  if (
    /(?<![\p{L}\p{N}])(?:không đồng|0 đồng|0đ|miễn phí)(?![\p{L}\p{N}])/iu.test(
      transcript
    )
  ) {
    return "expense";
  }
  return null;
}

const LEADING_TIME_PREFIX_REGEX =
  /^(?:hôm nay|bữa nay|bữa ni|hôm ni|sáng nay|trưa nay|chiều nay|tối nay|sáng ni|trưa ni|chiều ni|tối ni|hồi sáng ni|hồi trưa ni|hồi chiều ni|từ sáng giờ|hồi sáng giờ|sáng giờ|trưa giờ|chiều giờ|tối giờ|hôm qua|bữa qua|khi hôm|sáng qua|trưa qua|chiều qua|tối qua|qua|hôm kia|bữa kia|hôm tê|bữa tê|hồi sáng|hồi trưa|hồi chiều|hồi tối|hồi nãy|khi sáng|khi trưa|khi chiều|khi tối|khi nãy|bây chừ|vừa mới|mới|vừa)\s+(?:tôi\s+|mình\s+|em\s+)?/iu;

function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFallbackNoteFromTranscript(
  transcript: string,
  trailingMoneyPhrase?: string | null
): string {
  const cleaned = transcript
    .trim()
    .replace(/[.,;:!?]+$/g, "")
    .replace(/\s+/g, " ");
  if (!cleaned || cleaned.length > 90) return "";
  const stripped = cleaned.replace(LEADING_TIME_PREFIX_REGEX, "").trim();
  let base = stripped || cleaned;

  if (trailingMoneyPhrase && trailingMoneyPhrase.trim()) {
    const phrasePattern = escapeRegexLiteral(trailingMoneyPhrase.trim()).replace(
      /\s+/g,
      "\\s+"
    );
    const tailRegex = new RegExp(
      `(?:\\s+(?:hết|hệt|hếch|tốn|mất|giá))?\\s+${phrasePattern}$`,
      "iu"
    );
    const withoutMoney = base.replace(tailRegex, "").trim();
    if (withoutMoney.length >= 2) {
      base = withoutMoney;
    }
  }

  return normalizeTransactionNote(base);
}

/**
 * Dựng nhanh bản nháp đối chứng trên câu transcript thô nguyên bản (< 0.5ms, 0 LLM call)
 * để thanh "Ý bạn là: ..." trên UI có thể chuyển qua lại 0ms giữa bản đã khôi phục và bản gốc.
 */
function buildRawTranscriptAlternative(params: {
  rawTranscript: string;
  rawExtraction: RawLLMExtraction;
  capturedAt: string;
  allowedCategories: WhitelistCategory[];
  mappings: CategoryMappingRule[];
}): RawTranscriptDraftAlternative {
  const {
    rawTranscript,
    rawExtraction,
    capturedAt,
    allowedCategories,
    mappings,
  } = params;

  const warnings: string[] = [];
  const ambig = detectAmbiguousMoneyInTranscript(rawTranscript);
  const extractedFromRaw = extractMoneyFromTranscript(rawTranscript);

  let moneyRes = extractedFromRaw.result;
  if (moneyRes.status === "empty" && rawExtraction.amount_raw?.trim()) {
    const restoredRawText = restoreVietnameseTranscript(rawTranscript)
      .restored.toLowerCase();
    const restoredAmountPhrase = restoreVietnameseTranscript(
      rawExtraction.amount_raw
    )
      .restored.trim()
      .toLowerCase();
    if (
      restoredAmountPhrase.length > 0 &&
      restoredRawText.includes(restoredAmountPhrase)
    ) {
      moneyRes = normalizeVietnameseMoney(
        rawExtraction.amount_raw,
        rawTranscript
      );
    }
  }

  let amountVnd: number | null = null;
  let forcedReason: ExtractionReasonCode | null = null;
  let forcedQuestion: string | null = null;

  if (ambig && ambig.status === "clarify") {
    forcedReason = ambig.reasonCode;
    forcedQuestion = ambig.message;
  } else if (moneyRes.status === "clarify") {
    forcedReason = moneyRes.reasonCode;
    forcedQuestion = moneyRes.message;
  } else if (moneyRes.status === "ok") {
    amountVnd = moneyRes.amountVnd;
    warnings.push(...moneyRes.warnings);
  }

  const implicitDate = inferImplicitDateExpression(rawTranscript);
  const dateResult = normalizeVietnameseDate(implicitDate, capturedAt);
  let transactionDate: string | null = null;
  let dateStatus: "exact" | "unknown" = "exact";

  if (dateResult.status === "future_blocked") {
    warnings.push("FUTURE_DATE_BLOCKED");
    if (!forcedReason) {
      forcedReason = "AMBIGUOUS_DATE";
      forcedQuestion = dateResult.message;
    }
    dateStatus = "unknown";
  } else {
    transactionDate = dateResult.transactionDate;
    dateStatus = dateResult.dateStatus;
    warnings.push(...dateResult.warnings);
    if (dateStatus === "unknown" && isImmediatePastLeadIn(rawTranscript)) {
      transactionDate = getTodayVnDate(capturedAt);
      dateStatus = "exact";
      const idx = warnings.indexOf("DATE_UNKNOWN");
      if (idx !== -1) warnings.splice(idx, 1);
    }
  }

  const txType =
    rawExtraction.transaction_type ??
    inferRescueTransactionType(rawTranscript, allowedCategories, mappings) ??
    "expense";

  const rawNote = buildFallbackNoteFromTranscript(
    rawTranscript,
    extractedFromRaw.matchedPhrase
  );
  const resolved = resolveCategory({
    transcript: rawTranscript,
    merchant: null,
    keyword: null,
    note: rawNote,
    llmCategoryName: null,
    transactionType: txType,
    allowedCategories,
    mappings,
  });

  if (resolved.mappingConflict) {
    warnings.push("MAPPING_CONFLICT");
  }

  let outcome: ExtractionOutcome = "extract";
  let reasonCode: ExtractionReasonCode = "OK";
  let clarificationQuestion: string | null = null;

  if (forcedReason) {
    outcome = "clarify";
    reasonCode = forcedReason;
    clarificationQuestion = forcedQuestion;
  } else if (amountVnd === null) {
    outcome = "clarify";
    reasonCode = "MISSING_AMOUNT";
    clarificationQuestion = "Số tiền của giao dịch này là bao nhiêu (đ)?";
  }

  return {
    pipelineStatus:
      outcome === "clarify" ? "needs_clarification" : "ready_for_review",
    outcome,
    reasonCode,
    draft: {
      transactionType: txType,
      amountVnd,
      categoryId: resolved.categoryId,
      categoryName: resolved.categoryName,
      categorySource: resolved.categorySource,
      transactionDate,
      dateStatus,
      note: rawNote,
    },
    warnings: Array.from(new Set(warnings)),
    mappingConflict: resolved.mappingConflict,
    conflictCandidates: resolved.conflictCandidates,
    clarificationQuestion,
  };
}

/**
 * Áp dụng toàn bộ quy tắc nghiệp vụ xác định sau khi Zod xác thực JSON của LLM (B3 pipeline).
 * - Không bao giờ tự đoán số tiền khi mơ hồ hoặc từ lóng trùng đơn vị vật lý.
 * - Chuẩn hóa ngày theo giờ Việt Nam (`Asia/Ho_Chi_Minh`) và chặn ngày tương lai.
 * - Áp dụng mapping `merchant > keyword`, phát hiện xung đột liên tầng và gắn cờ xung đột.
 * - Khôi phục âm vị/thanh điệu có kiểm chứng ("Ý bạn là: ...") kèm bản đối chứng `rawAlternative` 0ms.
 */
export function applyDeterministicRules(
  input: ApplyRulesInput
): DeterministicEvaluation {
  const { raw, transcript, capturedAt, allowedCategories, mappings } = input;
  const warnings: string[] = [];

  const suggestedTranscript = resolvePhoneticSuggestion(
    transcript,
    raw.suggested_transcript
  );
  const effectiveTranscript = suggestedTranscript ?? transcript;

  const rawAlternative = suggestedTranscript
    ? buildRawTranscriptAlternative({
        rawTranscript: transcript,
        rawExtraction: raw,
        capturedAt,
        allowedCategories,
        mappings,
      })
    : null;

  // 1. Trường hợp bị từ chối ngoài phạm vi (nhiều giao dịch / không phải giao dịch).
  // Nếu LLM tự mâu thuẫn (outcome=reject nhưng reason_code thuộc nhóm cần hỏi làm rõ)
  // HOẶC câu ngắn thiếu tiền nhưng có tín hiệu giao dịch đơn rõ ràng ("Đổ xăng", "Ăn phở", DEV-045)
  // và KHÔNG phải câu lệnh hệ thống / câu hỏi / dự định (bảo toàn 20/20 OOS) -> chuyển sang nhánh clarify.
  const isClarifyReasonOnReject =
    raw.reason_code === "MISSING_AMOUNT" ||
    raw.reason_code === "MISSING_TYPE" ||
    raw.reason_code === "AMBIGUOUS_SLANG";

  const rescuedTxType =
    raw.outcome === "reject" && raw.reason_code !== "MULTIPLE_TRANSACTIONS"
      ? inferRescueTransactionType(
          effectiveTranscript,
          allowedCategories,
          mappings
        )
      : null;

  if (
    raw.outcome === "reject" &&
    !isClarifyReasonOnReject &&
    rescuedTxType === null
  ) {
    const finalRejectReason =
      raw.reason_code === "OK" ? "NOT_A_TRANSACTION" : raw.reason_code;
    const suppressRejectedSuggestion =
      finalRejectReason === "MULTIPLE_TRANSACTIONS" ||
      looksLikeMultipleTransactions(effectiveTranscript) ||
      isNonTransactionMetaOrCommand(effectiveTranscript);

    const activeRejectedSuggestion = suppressRejectedSuggestion
      ? null
      : suggestedTranscript;

    const suggestedAlternative = activeRejectedSuggestion
      ? buildRawTranscriptAlternative({
          rawTranscript: activeRejectedSuggestion,
          rawExtraction: raw,
          capturedAt,
          allowedCategories,
          mappings,
        })
      : null;

    return {
      pipelineStatus: "rejected",
      outcome: "reject",
      reasonCode: finalRejectReason,
      draft: buildEmptyDraft(),
      warnings: [],
      mappingConflict: false,
      conflictCandidates: [],
      clarificationQuestion: null,
      suggestedTranscript: activeRejectedSuggestion,
      rawAlternative: suppressRejectedSuggestion ? null : rawAlternative,
      suggestedAlternative,
    };
  }

  // 2. Chuẩn hóa số tiền xác định (kiểm tra trước để bắt trường hợp LLM lỡ đoán "2 lít xăng" = 200k)
  const primaryMoneyFromRaw = normalizeVietnameseMoney(
    raw.amount_raw,
    effectiveTranscript
  );
  const moneyFromRaw =
    primaryMoneyFromRaw.status === "empty" && suggestedTranscript
      ? extractMoneyFromTranscript(effectiveTranscript).result
      : primaryMoneyFromRaw;
  const transcriptAmbiguity =
    moneyFromRaw.status === "clarify"
      ? moneyFromRaw
      : detectAmbiguousMoneyInTranscript(effectiveTranscript);

  let amountVnd: number | null = null;
  let forcedReason: ExtractionReasonCode | null = null;
  let forcedQuestion: string | null = null;

  if (transcriptAmbiguity && transcriptAmbiguity.status === "clarify") {
    forcedReason = transcriptAmbiguity.reasonCode;
    forcedQuestion = transcriptAmbiguity.message;
  } else if (moneyFromRaw.status === "ok") {
    amountVnd = moneyFromRaw.amountVnd;
    warnings.push(...moneyFromRaw.warnings);
  } else if (
    raw.amount_vnd !== null &&
    Number.isInteger(raw.amount_vnd) &&
    raw.amount_vnd > 0
  ) {
    amountVnd = raw.amount_vnd;
    warnings.push(...getAmountWarnings(raw.amount_vnd));
  }

  // 3. Chuẩn hóa thời gian xác định phía server (INV-03)
  const effectiveDateExpr =
    raw.date_expression && raw.date_expression.trim()
      ? raw.date_expression
      : inferImplicitDateExpression(effectiveTranscript);
  const dateResult = normalizeVietnameseDate(effectiveDateExpr, capturedAt);
  let transactionDate: string | null = null;
  let dateStatus: "exact" | "unknown" = "exact";

  if (dateResult.status === "future_blocked") {
    warnings.push("FUTURE_DATE_BLOCKED");
    if (!forcedReason) {
      forcedReason = "AMBIGUOUS_DATE";
      forcedQuestion = dateResult.message;
    }
    transactionDate = null;
    dateStatus = "unknown";
  } else {
    transactionDate = dateResult.transactionDate;
    dateStatus = dateResult.dateStatus;
    warnings.push(...dateResult.warnings);
    if (
      dateStatus === "unknown" &&
      isImmediatePastLeadIn(effectiveTranscript)
    ) {
      transactionDate = getTodayVnDate(capturedAt);
      dateStatus = "exact";
      const idx = warnings.indexOf("DATE_UNKNOWN");
      if (idx !== -1) warnings.splice(idx, 1);
    }
  }

  // 4. Chuẩn hóa ghi chú trước rồi phân loại danh mục & kiểm tra xung đột mapping (D-10)
  const txType = raw.transaction_type ?? rescuedTxType;
  const noteInput = suggestedTranscript
    ? restoreVietnameseTranscript(raw.note ?? "").restored
    : (raw.note ?? "");
  const primaryNote = normalizeTransactionNote(noteInput);
  const safeNote =
    primaryNote || buildFallbackNoteFromTranscript(effectiveTranscript);

  let categoryId: string | null = null;
  let categoryName: string | null = null;
  let categorySource: CategorySource | null = null;
  let mappingConflict = false;
  let conflictCandidates: ConflictCandidate[] = [];

  if (txType) {
    const resolved = resolveCategory({
      transcript: effectiveTranscript,
      merchant: raw.merchant,
      keyword: raw.keyword,
      note: safeNote,
      llmCategoryName: raw.category_name,
      transactionType: txType,
      allowedCategories,
      mappings,
    });
    categoryId = resolved.categoryId;
    categoryName = resolved.categoryName;
    categorySource = resolved.categorySource;
    mappingConflict = resolved.mappingConflict;
    conflictCandidates = resolved.conflictCandidates;
    if (mappingConflict) {
      warnings.push("MAPPING_CONFLICT");
    }
  }

  // 5. Quyết định trạng thái cuối cùng (ready_for_review vs needs_clarification)
  const missingType = txType === null;
  const missingAmount = amountVnd === null;

  let finalReason: ExtractionReasonCode = raw.reason_code;
  let finalOutcome: ExtractionOutcome =
    raw.outcome === "reject" ? "clarify" : raw.outcome;
  let clarificationQuestion: string | null = raw.clarification_question;

  if (forcedReason) {
    finalOutcome = "clarify";
    finalReason = forcedReason;
    clarificationQuestion = forcedQuestion ?? clarificationQuestion;
  } else if (missingType) {
    finalOutcome = "clarify";
    finalReason = "MISSING_TYPE";
    clarificationQuestion =
      clarificationQuestion ??
      "Giao dịch này là khoản chi hay khoản thu?";
  } else if (missingAmount) {
    finalOutcome = "clarify";
    finalReason =
      raw.reason_code === "AMBIGUOUS_SLANG"
        ? "AMBIGUOUS_SLANG"
        : "MISSING_AMOUNT";
    clarificationQuestion =
      clarificationQuestion ?? "Số tiền của giao dịch này là bao nhiêu (đ)?";
  } else if (
    raw.outcome === "clarify" &&
    raw.reason_code === "AMBIGUOUS_DATE" &&
    dateStatus === "exact" &&
    transactionDate !== null
  ) {
    // LLM không biết ngày hiện tại nên có thể hỏi lại thứ trong tuần;
    // khi server đã chuẩn hóa chính xác (không phải ngày tương lai) và đủ tiền/loại -> ready_for_review.
    finalOutcome = "extract";
    finalReason = "OK";
    clarificationQuestion = null;
  } else if (
    raw.outcome === "clarify" &&
    raw.reason_code === "AMBIGUOUS_SLANG" &&
    !transcriptAmbiguity &&
    moneyFromRaw.status === "ok" &&
    amountVnd !== null
  ) {
    // Lexicon xác nhận không có danh từ ngữ cảnh mơ hồ và đã chuẩn hóa được số tiền hợp lệ -> ready_for_review.
    finalOutcome = "extract";
    finalReason = "OK";
    clarificationQuestion = null;
  } else if (finalOutcome === "clarify") {
    if (finalReason === "OK" || finalReason === "NOT_A_TRANSACTION") {
      finalReason = "UNINTELLIGIBLE";
    }
    clarificationQuestion =
      clarificationQuestion ??
      "Vui lòng kiểm tra và xác nhận lại thông tin giao dịch.";
  } else {
    finalOutcome = "extract";
    finalReason = "OK";
    clarificationQuestion = null;
  }

  const pipelineStatus: DraftPipelineStatus =
    finalOutcome === "clarify" ? "needs_clarification" : "ready_for_review";

  return {
    pipelineStatus,
    outcome: finalOutcome,
    reasonCode: finalReason,
    draft: {
      transactionType: txType,
      amountVnd,
      categoryId,
      categoryName,
      categorySource,
      transactionDate,
      dateStatus,
      note: safeNote,
    },
    warnings: Array.from(new Set(warnings)),
    mappingConflict,
    conflictCandidates,
    clarificationQuestion,
    suggestedTranscript,
    rawAlternative,
  };
}
