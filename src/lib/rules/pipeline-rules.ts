import { z } from "zod";
import {
  resolveCategory,
  type CategoryMappingRule,
  type CategorySource,
  type ConflictCandidate,
  type WhitelistCategory,
} from "./category-mapper";
import {
  getTodayVnDate,
  normalizeVietnameseDate,
} from "./date-normalizer";
import {
  detectAmbiguousMoneyInTranscript,
  getAmountWarnings,
  normalizeVietnameseMoney,
} from "./money-normalizer";
import { normalizeTransactionNote } from "./note-normalizer";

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
 * Lược đồ Zod đồng bộ 1-1 với prompts/extraction_v1.md (SCHEMA_VERSION = v1.0).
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

export interface DeterministicEvaluation {
  pipelineStatus: DraftPipelineStatus;
  outcome: ExtractionOutcome;
  reasonCode: ExtractionReasonCode;
  draft: TransactionDraft;
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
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
  "tuần trước",
  "tuần rồi",
  "hôm qua",
  "hôm kia",
  "năm ngoái",
  "năm trước",
  "hôm bữa",
  "bữa trước",
] as const;

function isImmediatePastLeadIn(transcript: string): boolean {
  const clean = transcript.toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^(mới|vừa)\s+/iu.test(clean)) return false;
  return !PAST_OVERRIDE_PATTERNS.some((p) => clean.includes(p));
}

/**
 * Áp dụng toàn bộ quy tắc nghiệp vụ xác định sau khi Zod xác thực JSON của LLM (B3 pipeline).
 * - Không bao giờ tự đoán số tiền khi mơ hồ hoặc từ lóng trùng đơn vị vật lý.
 * - Chuẩn hóa ngày theo giờ Việt Nam (`Asia/Ho_Chi_Minh`) và chặn ngày tương lai.
 * - Áp dụng mapping `merchant > keyword` và gắn cờ xung đột.
 */
export function applyDeterministicRules(
  input: ApplyRulesInput
): DeterministicEvaluation {
  const { raw, transcript, capturedAt, allowedCategories, mappings } = input;
  const warnings: string[] = [];

  // 1. Trường hợp bị từ chối ngoài phạm vi (nhiều giao dịch / không phải giao dịch).
  // Nếu LLM tự mâu thuẫn (outcome=reject nhưng reason_code thuộc nhóm cần hỏi làm rõ)
  // thì để rơi xuống nhánh clarify xác định phía dưới thay vì chặn cụt.
  const isClarifyReasonOnReject =
    raw.reason_code === "MISSING_AMOUNT" ||
    raw.reason_code === "MISSING_TYPE" ||
    raw.reason_code === "AMBIGUOUS_SLANG";
  if (raw.outcome === "reject" && !isClarifyReasonOnReject) {
    return {
      pipelineStatus: "rejected",
      outcome: "reject",
      reasonCode:
        raw.reason_code === "OK" ? "NOT_A_TRANSACTION" : raw.reason_code,
      draft: buildEmptyDraft(),
      warnings: [],
      mappingConflict: false,
      conflictCandidates: [],
      clarificationQuestion: null,
    };
  }

  // 2. Chuẩn hóa số tiền xác định (kiểm tra trước để bắt trường hợp LLM lỡ đoán "2 lít xăng" = 200k)
  const moneyFromRaw = normalizeVietnameseMoney(raw.amount_raw, transcript);
  const transcriptAmbiguity =
    moneyFromRaw.status === "clarify"
      ? moneyFromRaw
      : detectAmbiguousMoneyInTranscript(transcript);

  let amountVnd: number | null = null;
  let forcedReason: ExtractionReasonCode | null = null;
  let forcedQuestion: string | null = null;

  if (transcriptAmbiguity && transcriptAmbiguity.status === "clarify") {
    forcedReason = transcriptAmbiguity.reasonCode;
    forcedQuestion = transcriptAmbiguity.message;
  } else if (moneyFromRaw.status === "ok") {
    amountVnd = moneyFromRaw.amountVnd;
    warnings.push(...moneyFromRaw.warnings);
  } else if (raw.amount_vnd !== null && Number.isInteger(raw.amount_vnd) && raw.amount_vnd > 0) {
    amountVnd = raw.amount_vnd;
    warnings.push(...getAmountWarnings(raw.amount_vnd));
  }

  // 3. Chuẩn hóa thời gian xác định phía server (INV-03)
  const dateResult = normalizeVietnameseDate(raw.date_expression, capturedAt);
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
    if (dateStatus === "unknown" && isImmediatePastLeadIn(transcript)) {
      transactionDate = getTodayVnDate(capturedAt);
      dateStatus = "exact";
      const idx = warnings.indexOf("DATE_UNKNOWN");
      if (idx !== -1) warnings.splice(idx, 1);
    }
  }

  // 4. Phân loại danh mục & kiểm tra xung đột mapping (D-10)
  const txType = raw.transaction_type;
  let categoryId: string | null = null;
  let categoryName: string | null = null;
  let categorySource: CategorySource | null = null;
  let mappingConflict = false;
  let conflictCandidates: ConflictCandidate[] = [];

  if (txType) {
    const resolved = resolveCategory({
      transcript,
      merchant: raw.merchant,
      keyword: raw.keyword,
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

  const safeNote = normalizeTransactionNote(raw.note ?? "");

  // 5. Quyết định trạng thái cuối cùng (ready_for_review vs needs_clarification)
  const missingType = txType === null;
  const missingAmount = amountVnd === null;

  let finalReason: ExtractionReasonCode = raw.reason_code;
  let finalOutcome: ExtractionOutcome = raw.outcome;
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
  } else if (raw.outcome === "clarify") {
    finalOutcome = "clarify";
    if (finalReason === "OK") {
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
  };
}
