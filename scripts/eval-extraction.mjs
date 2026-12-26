#!/usr/bin/env node
/**
 * Script đánh giá AI & Ablation (B0 -> B3) theo giao thức TEST_PLAN.md §5 (INV-10).
 * - Đồng bộ trực tiếp với:
 *   + src/lib/ai/prompts.ts (prompt & json_schema v1.0)
 *   + src/lib/rules/date-normalizer.ts (bao gồm thứ trong tuần tiếng Việt)
 *   + src/lib/rules/category-mapper.ts (merchant > keyword, Unicode boundary, xung đột)
 *   + src/lib/rules/note-normalizer.ts (chuẩn hóa động từ khẩu ngữ)
 *   + config/lexicon_v1.json (từ lóng & số tiền tiếng Việt)
 *   + supabase/migrations/0002_seed_defaults.sql (12 danh mục & toàn bộ mapping mặc định)
 * - KHÓA CỨNG: TỪ CHỐI chạy `--split=test` nếu không truyền `--confirm-gate5-freeze`.
 */

import fs from "node:fs";
import path from "node:path";
import {
  EXTRACTION_FEW_SHOT_MESSAGES,
  EXTRACTION_JSON_SCHEMA,
  buildRetryPrompt,
  buildSystemPrompt,
  buildUserPrompt,
} from "../src/lib/ai/prompts.ts";
import { resolveCategory } from "../src/lib/rules/category-mapper.ts";
import {
  addDaysToIsoDate,
  getTodayVnDate,
  normalizeVietnameseDate,
} from "../src/lib/rules/date-normalizer.ts";
import { normalizeTransactionNote } from "../src/lib/rules/note-normalizer.ts";

const REFERENCE_CAPTURED_AT = "2026-12-26T05:00:00.000Z";
const REFERENCE_TODAY_VN = getTodayVnDate(REFERENCE_CAPTURED_AT);

const SPLIT_FILES = {
  dev: "data/sentence_bank_dev.csv",
  edge: "data/edge_cases_50.csv",
  oos: "data/oos_cases_20.csv",
  test: "data/sentence_bank_test.csv",
};

const VALID_OUTCOMES = new Set(["extract", "clarify", "reject"]);
const VALID_REASON_CODES = new Set([
  "OK",
  "MISSING_AMOUNT",
  "MISSING_TYPE",
  "AMBIGUOUS_SLANG",
  "AMBIGUOUS_DATE",
  "MULTIPLE_TRANSACTIONS",
  "NOT_A_TRANSACTION",
  "UNINTELLIGIBLE",
]);

const LEXICON = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "config/lexicon_v1.json"), "utf8")
);
const DIGIT_WORDS = LEXICON.digits;
const SLANG_UNITS = LEXICON.slang_units;
const VAGUE_QUANTIFIERS = LEXICON.vague_quantifiers_triggering_clarify;
const ZERO_EXPRESSIONS = LEXICON.zero_amount_expressions_triggering_clarify;
const REFERENCE_MIN_VND = LEXICON.reference_range.min_vnd;
const REFERENCE_MAX_VND = LEXICON.reference_range.max_vnd;
const AMOUNT_RANGE_WARNING = LEXICON.reference_range.warning_code;

const TRAILING_MODAL_PARTICLES = new Set([
  "lận",
  "luôn",
  "rồi",
  "nha",
  "nhé",
  "á",
  "ạ",
  "thôi",
  "đấy",
  "đó",
  "nè",
]);

/**
 * Đọc trực tiếp 12 danh mục mặc định và toàn bộ mapping từ supabase/migrations/0002_seed_defaults.sql
 * để bảo đảm script đánh giá luôn khớp 1-1 với dữ liệu seed trong cơ sở dữ liệu.
 */
function loadSeedCategoriesAndMappings() {
  const sqlPath = path.resolve(
    process.cwd(),
    "supabase/migrations/0002_seed_defaults.sql"
  );
  const sql = fs.readFileSync(sqlPath, "utf8");

  const allowedCategories = [];
  const catIdByKey = new Map();
  const catRegex = /\(NULL,\s*'([^']+)',\s*'(expense|income)',\s*true\)/g;
  let idx = 1;
  let m;
  while ((m = catRegex.exec(sql)) !== null) {
    const id = `seed-cat-${idx++}`;
    const name = m[1];
    const type = m[2];
    allowedCategories.push({ id, name, type });
    catIdByKey.set(`${name}|${type}`, id);
  }

  const mappings = [];
  const mapRegex =
    /\('(merchant|keyword)',\s*'([^']+)',\s*'([^']+)',\s*'(expense|income)'\)/g;
  let mIdx = 1;
  while ((m = mapRegex.exec(sql)) !== null) {
    const matchType = m[1];
    const pattern = m[2];
    const catName = m[3];
    const catType = m[4];
    const categoryId = catIdByKey.get(`${catName}|${catType}`);
    if (categoryId) {
      mappings.push({
        id: `seed-map-${mIdx++}`,
        matchType,
        pattern,
        categoryId,
      });
    }
  }

  return { allowedCategories, mappings };
}

const {
  allowedCategories: SEED_CATEGORIES,
  mappings: SEED_MAPPINGS,
} = loadSeedCategoriesAndMappings();

const ALLOWED_CATEGORY_NAMES = SEED_CATEGORIES.map((c) => c.name);

// ============================================================================
// Port 1-1 từ src/lib/rules/money-normalizer.ts (LEXICON_VERSION = v1.0)
// ============================================================================

function normalizeText(raw) {
  return String(raw)
    .toLowerCase()
    .replace(/["""'']/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasVietnameseWord(text, phrase) {
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(phrase.toLowerCase())}(?![\\p{L}\\p{N}])`,
    "iu"
  );
  return regex.test(text);
}

function buildRangeWarnings(amountVnd) {
  if (amountVnd < REFERENCE_MIN_VND || amountVnd > REFERENCE_MAX_VND) {
    return [AMOUNT_RANGE_WARNING];
  }
  return [];
}

function checkZeroOnly(text) {
  for (const zeroExpr of ZERO_EXPRESSIONS) {
    if (hasVietnameseWord(text, zeroExpr)) {
      return {
        status: "clarify",
        reasonCode: "MISSING_AMOUNT",
        message: "Số tiền giao dịch phải lớn hơn 0 VND.",
      };
    }
  }
  return null;
}

function checkVagueOrZero(text) {
  const zero = checkZeroOnly(text);
  if (zero) return zero;
  for (const vague of VAGUE_QUANTIFIERS) {
    if (hasVietnameseWord(text, vague)) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Số tiền không rõ ràng ("${vague}").`,
      };
    }
  }
  return null;
}

function checkAmbiguousSlangContext(combinedText, amountText) {
  for (const slang of SLANG_UNITS) {
    if (!hasVietnameseWord(amountText, slang.token)) continue;
    const matchedNoun = slang.ambiguous_context_nouns.find((noun) =>
      hasVietnameseWord(combinedText, noun)
    );
    if (matchedNoun) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Từ "${slang.token}" đi cùng "${matchedNoun}" có thể là đơn vị số lượng/thể tích.`,
      };
    }
  }
  return null;
}

function readSingleDigit(token) {
  if (/^\d+$/.test(token)) {
    const n = Number.parseInt(token, 10);
    return Number.isFinite(n) ? n : null;
  }
  if (Object.prototype.hasOwnProperty.call(DIGIT_WORDS, token)) {
    return DIGIT_WORDS[token];
  }
  return null;
}

function parseVietnameseSubThousand(tokens) {
  if (tokens.length === 0) return null;
  if (tokens.length === 1 && /^\d+$/.test(tokens[0])) {
    return Number.parseInt(tokens[0], 10);
  }
  if (tokens.length === 1 && /^\d+[.,]\d+$/.test(tokens[0])) {
    return Number.parseFloat(tokens[0].replace(",", "."));
  }

  let total = 0;
  let i = 0;
  let matchedAny = false;

  if (tokens[i] === "trăm") {
    total += 100;
    i += 1;
    matchedAny = true;
  } else if (i + 1 < tokens.length && tokens[i + 1] === "trăm") {
    const h = readSingleDigit(tokens[i]);
    if (h === null) return null;
    total += h * 100;
    i += 2;
    matchedAny = true;
  }

  const rem = tokens.slice(i);
  if (rem.length === 0) return matchedAny ? total : null;

  if ((rem[0] === "linh" || rem[0] === "lẻ") && rem.length === 2) {
    const d = readSingleDigit(rem[1]);
    if (d === null) return null;
    return total + d;
  }
  if (rem.length === 1 && rem[0] === "rưỡi" && matchedAny) {
    return total + 50;
  }
  if (rem.length === 1) {
    if (rem[0] === "mười") return total + 10;
    const d = readSingleDigit(rem[0]);
    if (d === null) return null;
    return matchedAny ? total + d * 10 : d;
  }
  if (rem[1] === "chục") {
    const tens = readSingleDigit(rem[0]);
    if (tens === null) return null;
    let val = total + tens * 10;
    if (rem.length === 3) {
      const ones = readSingleDigit(rem[2]);
      if (ones === null) return null;
      val += ones;
    } else if (rem.length > 3) return null;
    return val;
  }
  if (rem[0] === "mười" && rem.length === 2) {
    const ones = readSingleDigit(rem[1]);
    if (ones === null) return null;
    return total + 10 + ones;
  }
  if (rem[1] === "mươi") {
    const tens = readSingleDigit(rem[0]);
    if (tens === null) return null;
    let val = total + tens * 10;
    if (rem.length === 3) {
      const ones = readSingleDigit(rem[2]);
      if (ones === null) return null;
      val += ones;
    } else if (rem.length > 3) return null;
    return val;
  }
  if (rem.length === 2) {
    const tens = readSingleDigit(rem[0]);
    const ones = readSingleDigit(rem[1]);
    if (tens !== null && ones !== null && tens >= 2 && tens <= 9 && ones <= 9) {
      return total + tens * 10 + ones;
    }
  }
  return null;
}

function parseRemainderAfterUnit(tailTokens, unitValue) {
  if (tailTokens.length === 0) return 0;
  if (tailTokens[0] === "rưỡi") {
    return tailTokens.length === 1 ? unitValue * 0.5 : null;
  }
  const kIdx = tailTokens.findIndex((t) => t === "ngàn" || t === "nghìn" || t === "k");
  if (kIdx !== -1 && unitValue >= 1_000_000) {
    const kPart = parseVietnameseSubThousand(tailTokens.slice(0, kIdx));
    if (kPart === null) return null;
    const afterK = tailTokens.slice(kIdx + 1);
    const kTail = afterK.length === 0 ? 0 : parseRemainderAfterUnit(afterK, 1_000);
    if (kTail === null) return null;
    return kPart * 1_000 + kTail;
  }
  if (tailTokens.length === 1) {
    const single = readSingleDigit(tailTokens[0]);
    if (single !== null && single >= 1 && single <= 9) {
      return single * (unitValue / 10);
    }
    return null;
  }
  const sub = parseVietnameseSubThousand(tailTokens);
  if (sub !== null && sub > 0 && sub < 1000) {
    if (unitValue === 1_000_000 || unitValue === 100_000) return sub * 1_000;
    if (unitValue === 1_000) return sub;
  }
  return null;
}

function parseTokensToVnd(rawTokens) {
  const tokens = rawTokens.filter(
    (t) => t !== "đồng" && t !== "vnd" && t !== "vnđ" && t !== "đ"
  );
  while (tokens.length > 1 && TRAILING_MODAL_PARTICLES.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  if (tokens.length === 0) return null;

  if (tokens.length === 1) {
    const compact = tokens[0];
    const kMatch = compact.match(/^(\d+(?:[.,]\d+)?)(k|ngàn|nghìn)$/);
    if (kMatch) {
      const val = Number.parseFloat(kMatch[1].replace(",", "."));
      if (Number.isFinite(val) && val > 0) return { amountVnd: Math.round(val * 1_000), usedSlang: null };
    }
    const trMatch = compact.match(/^(\d+(?:[.,]\d+)?)(tr|triệu)$/);
    if (trMatch) {
      const val = Number.parseFloat(trMatch[1].replace(",", "."));
      if (Number.isFinite(val) && val > 0) return { amountVnd: Math.round(val * 1_000_000), usedSlang: null };
    }
    if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) {
      const val = Number.parseInt(compact.replace(/[.,]/g, ""), 10);
      if (Number.isFinite(val) && val > 0) return { amountVnd: val, usedSlang: null };
    }
    if (/^\d+$/.test(compact)) {
      const val = Number.parseInt(compact, 10);
      if (Number.isFinite(val) && val > 0) return { amountVnd: val, usedSlang: null };
    }
  }

  if (tokens.length === 2 && tokens[0] === "nửa") {
    if (tokens[1] === "triệu" || tokens[1] === "tr") return { amountVnd: 500_000, usedSlang: null };
    const slangHalf = SLANG_UNITS.find((s) => s.token === tokens[1]);
    if (slangHalf) return { amountVnd: Math.round(slangHalf.multiplier_vnd * 0.5), usedSlang: slangHalf.token };
  }

  for (const slang of SLANG_UNITS) {
    const sIdx = tokens.indexOf(slang.token);
    if (sIdx !== -1) {
      const head = parseVietnameseSubThousand(tokens.slice(0, sIdx));
      if (head === null || head <= 0) return null;
      const tail = parseRemainderAfterUnit(tokens.slice(sIdx + 1), slang.multiplier_vnd);
      if (tail === null) return null;
      return { amountVnd: Math.round(head * slang.multiplier_vnd + tail), usedSlang: slang.token };
    }
  }

  const trIdx = tokens.findIndex((t) => t === "triệu" || t === "tr");
  if (trIdx !== -1) {
    const head = parseVietnameseSubThousand(tokens.slice(0, trIdx));
    if (head === null || head <= 0) return null;
    const tail = parseRemainderAfterUnit(tokens.slice(trIdx + 1), 1_000_000);
    if (tail === null) return null;
    return { amountVnd: Math.round(head * 1_000_000 + tail), usedSlang: null };
  }

  const kIdx = tokens.findIndex((t) => t === "ngàn" || t === "nghìn" || t === "k");
  if (kIdx !== -1) {
    const head = parseVietnameseSubThousand(tokens.slice(0, kIdx));
    if (head === null || head <= 0) return null;
    const tail = parseRemainderAfterUnit(tokens.slice(kIdx + 1), 1_000);
    if (tail === null) return null;
    return { amountVnd: Math.round(head * 1_000 + tail), usedSlang: null };
  }

  const hasExplicitDong = rawTokens.some(
    (t) => t === "đồng" || t === "vnd" || t === "vnđ" || t === "đ"
  );
  const sub = parseVietnameseSubThousand(tokens);
  if (sub !== null && sub > 0) {
    if (hasExplicitDong) return { amountVnd: Math.round(sub), usedSlang: null };
    if (tokens.includes("trăm") && sub >= 100 && sub < 1000) {
      return { amountVnd: Math.round(sub * 1_000), usedSlang: null };
    }
  }
  return null;
}

function normalizeVietnameseMoney(amountText, fullTranscript) {
  const combined = normalizeText(fullTranscript ?? amountText ?? "");
  if (!amountText || !String(amountText).trim()) {
    const zero = combined ? checkZeroOnly(combined) : null;
    if (zero) return zero;
    return { status: "empty" };
  }
  const cleaned = normalizeText(amountText)
    .replace(/(\d)(đ|vnđ|vnd)$/u, "$1 $2")
    .replace(/[,;:!?]+$/g, "")
    .trim();
  if (!cleaned) return { status: "empty" };

  const zeroOrVague = checkVagueOrZero(cleaned);
  if (zeroOrVague) return zeroOrVague;

  const ambigSlang = checkAmbiguousSlangContext(combined || cleaned, cleaned);
  if (ambigSlang) return ambigSlang;

  const parsed = parseTokensToVnd(cleaned.split(/\s+/).filter(Boolean));
  if (!parsed || !Number.isInteger(parsed.amountVnd) || parsed.amountVnd <= 0) {
    return { status: "empty" };
  }
  return {
    status: "ok",
    amountVnd: parsed.amountVnd,
    warnings: buildRangeWarnings(parsed.amountVnd),
    usedSlang: parsed.usedSlang,
  };
}

function detectAmbiguousMoneyInTranscript(transcript) {
  const normalized = normalizeText(transcript);
  if (!normalized) return null;

  for (const vague of VAGUE_QUANTIFIERS) {
    if (hasVietnameseWord(normalized, vague)) {
      if (SLANG_UNITS.some((s) => hasVietnameseWord(normalized, s.token))) {
        return {
          status: "clarify",
          reasonCode: "AMBIGUOUS_SLANG",
          message: `Phát hiện cách nói số tiền không rõ ("${vague}").`,
        };
      }
    }
  }
  for (const slang of SLANG_UNITS) {
    if (!hasVietnameseWord(normalized, slang.token)) continue;
    const matchedNoun = slang.ambiguous_context_nouns.find((noun) =>
      hasVietnameseWord(normalized, noun)
    );
    if (matchedNoun) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Từ "${slang.token}" đi cùng "${matchedNoun}" có thể là đơn vị đo.`,
      };
    }
  }
  for (const zeroExpr of ZERO_EXPRESSIONS) {
    if (hasVietnameseWord(normalized, zeroExpr)) {
      return {
        status: "clarify",
        reasonCode: "MISSING_AMOUNT",
        message: "Số tiền bằng 0 hoặc miễn phí không thể lưu.",
      };
    }
  }
  return null;
}

// ============================================================================
// Kiểm tra lược đồ đồng bộ rawLLMExtractionSchema (SCHEMA_VERSION = v1.0)
// ============================================================================

function validateRawSchema(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, error: "Phản hồi không phải JSON object." };
  }
  const requiredKeys = [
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
  ];
  for (const k of requiredKeys) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) {
      return { ok: false, error: `Thiếu trường bắt buộc: ${k}` };
    }
  }
  if (!VALID_OUTCOMES.has(obj.outcome)) return { ok: false, error: `outcome không hợp lệ: ${obj.outcome}` };
  if (!VALID_REASON_CODES.has(obj.reason_code)) return { ok: false, error: `reason_code không hợp lệ: ${obj.reason_code}` };
  if (obj.transaction_type !== null && obj.transaction_type !== "expense" && obj.transaction_type !== "income") {
    return { ok: false, error: `transaction_type không hợp lệ: ${obj.transaction_type}` };
  }
  if (obj.amount_vnd !== null && (!Number.isInteger(obj.amount_vnd) || obj.amount_vnd <= 0)) {
    return { ok: false, error: `amount_vnd phải là số nguyên dương hoặc null` };
  }
  for (const strKey of ["amount_raw", "date_expression", "category_name", "merchant", "keyword", "note", "clarification_question"]) {
    if (obj[strKey] !== null && typeof obj[strKey] !== "string") {
      return { ok: false, error: `${strKey} phải là string hoặc null` };
    }
  }
  return { ok: true, data: obj };
}

/**
 * Port 1-1 từ applyDeterministicRules trong src/lib/rules/pipeline-rules.ts (chế độ B3).
 */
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
];

function isImmediatePastLeadIn(transcript) {
  const clean = transcript.toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^(mới|vừa)\s+/iu.test(clean)) return false;
  return !PAST_OVERRIDE_PATTERNS.some((p) => clean.includes(p));
}

/**
 * Port 1-1 từ applyDeterministicRules trong src/lib/rules/pipeline-rules.ts (chế độ B3).
 */
function applyB3Rules(raw, transcript) {
  if (raw.outcome === "reject") {
    return {
      outcome: "reject",
      reason_code: raw.reason_code === "OK" ? "NOT_A_TRANSACTION" : raw.reason_code,
      transaction_type: "",
      amount_vnd: null,
      category: "",
      transaction_date: null,
      date_status: "unknown",
      note: "",
    };
  }

  const moneyFromRaw = normalizeVietnameseMoney(raw.amount_raw, transcript);
  const transcriptAmbiguity =
    moneyFromRaw.status === "clarify"
      ? moneyFromRaw
      : detectAmbiguousMoneyInTranscript(transcript);

  let amountVnd = null;
  let forcedReason = null;

  if (transcriptAmbiguity && transcriptAmbiguity.status === "clarify") {
    forcedReason = transcriptAmbiguity.reasonCode;
  } else if (moneyFromRaw.status === "ok") {
    amountVnd = moneyFromRaw.amountVnd;
  } else if (raw.amount_vnd !== null && Number.isInteger(raw.amount_vnd) && raw.amount_vnd > 0) {
    amountVnd = raw.amount_vnd;
  }

  const dateResult = normalizeVietnameseDate(raw.date_expression, REFERENCE_CAPTURED_AT);
  let transactionDate = null;
  let dateStatus = "exact";

  if (dateResult.status === "future_blocked") {
    if (!forcedReason) forcedReason = "AMBIGUOUS_DATE";
    transactionDate = null;
    dateStatus = "unknown";
  } else {
    transactionDate = dateResult.transactionDate;
    dateStatus = dateResult.dateStatus;
    if (dateStatus === "unknown" && isImmediatePastLeadIn(transcript)) {
      transactionDate = getTodayVnDate(REFERENCE_CAPTURED_AT);
      dateStatus = "exact";
    }
  }

  const txType = raw.transaction_type;
  let categoryName = "";
  if (txType) {
    const resolved = resolveCategory({
      transcript,
      merchant: raw.merchant,
      keyword: raw.keyword,
      llmCategoryName: raw.category_name,
      transactionType: txType,
      allowedCategories: SEED_CATEGORIES,
      mappings: SEED_MAPPINGS,
    });
    categoryName = resolved.categoryName ?? "";
  }

  const note = normalizeTransactionNote(raw.note ?? "");
  const missingType = txType === null;
  const missingAmount = amountVnd === null;

  let finalOutcome = raw.outcome;
  let finalReason = raw.reason_code;

  if (forcedReason) {
    finalOutcome = "clarify";
    finalReason = forcedReason;
  } else if (missingType) {
    finalOutcome = "clarify";
    finalReason = "MISSING_TYPE";
  } else if (missingAmount) {
    finalOutcome = "clarify";
    finalReason = raw.reason_code === "AMBIGUOUS_SLANG" ? "AMBIGUOUS_SLANG" : "MISSING_AMOUNT";
  } else if (
    raw.outcome === "clarify" &&
    raw.reason_code === "AMBIGUOUS_DATE" &&
    dateStatus === "exact" &&
    transactionDate !== null
  ) {
    finalOutcome = "extract";
    finalReason = "OK";
  } else if (
    raw.outcome === "clarify" &&
    raw.reason_code === "AMBIGUOUS_SLANG" &&
    !transcriptAmbiguity &&
    moneyFromRaw.status === "ok" &&
    amountVnd !== null
  ) {
    finalOutcome = "extract";
    finalReason = "OK";
  } else if (raw.outcome === "clarify") {
    finalOutcome = "clarify";
    if (finalReason === "OK") finalReason = "UNINTELLIGIBLE";
  } else {
    finalOutcome = "extract";
    finalReason = "OK";
  }

  return {
    outcome: finalOutcome,
    reason_code: finalReason,
    transaction_type: txType ?? "",
    amount_vnd: amountVnd,
    category: categoryName,
    transaction_date: transactionDate,
    date_status: dateStatus,
    note,
  };
}

/**
 * Chế độ B2 (Ablation): LLM + JSON Schema + chuẩn hóa tiền/ngày cơ bản,
 * KHÔNG áp dụng phân nhánh an toàn clarify/reject và KHÔNG dùng bảng category_mappings.
 */
function applyB2Rules(raw, transcript) {
  const moneyFromRaw = normalizeVietnameseMoney(raw.amount_raw, transcript);
  const amountVnd =
    moneyFromRaw.status === "ok"
      ? moneyFromRaw.amountVnd
      : raw.amount_vnd !== null && Number.isInteger(raw.amount_vnd) && raw.amount_vnd > 0
        ? raw.amount_vnd
        : null;

  const dateResult = normalizeVietnameseDate(raw.date_expression, REFERENCE_CAPTURED_AT);
  const txType = raw.transaction_type ?? "";
  let categoryName = "";
  if (raw.category_name && ALLOWED_CATEGORY_NAMES.includes(raw.category_name)) {
    categoryName = raw.category_name;
  }

  return {
    outcome: "extract",
    reason_code: "OK",
    transaction_type: txType,
    amount_vnd: amountVnd,
    category: categoryName,
    transaction_date: dateResult.status === "ok" ? dateResult.transactionDate : null,
    date_status: dateResult.status === "ok" ? dateResult.dateStatus : "unknown",
    note: raw.note ?? "",
  };
}

// ============================================================================
// Chế độ B0 (Regex + từ khóa thuần, 0 LLM)
// ============================================================================

const B0_KEYWORDS = [
  ["Ăn uống", ["phở", "bún", "cơm", "xôi", "bánh mì", "cà phê", "cafe", "trà sữa", "hải sản", "lẩu"]],
  ["Di chuyển", ["đổ xăng", "gửi xe", "grab", "xanh sm", "taxi", "xe buýt", "thay nhớt"]],
  ["Mua sắm", ["shopee", "lazada", "áo", "giày", "tai nghe", "bàn phím", "laptop", "vớ"]],
  ["Hóa đơn & Tiện ích", ["tiền điện", "tiền nước", "wifi", "internet", "4g", "thẻ điện thoại"]],
  ["Nhà ở & Sinh hoạt", ["tiền trọ", "thuê phòng", "khăn giấy", "bách hóa xanh"]],
  ["Sức khỏe", ["thuốc", "khám", "long châu", "pharmacity"]],
  ["Học tập", ["học phí", "sách", "giáo trình", "tài liệu"]],
  ["Giải trí", ["xem phim", "cgv", "karaoke", "đi chơi"]],
  ["Chi khác", ["cắt tóc", "đám cưới", "mừng cưới"]],
  ["Lương & Trợ cấp", ["lương", "trợ cấp", "học bổng"]],
  ["Thưởng & Quà tặng", ["thưởng", "hoàn tiền"]],
  ["Thu khác", ["bán ", "trả nợ"]],
];

function predictB0Date(lower) {
  if (/(ngày mai|sáng mai|chiều mai|tối mai|tuần sau|tuần tới|tháng sau)/i.test(lower)) {
    return { blocked: true, transaction_date: null, date_status: "unknown" };
  }
  if (/(tuần rồi|tuần trước|tháng trước|tháng rồi|hôm bữa|đầu tháng|giữa tháng|cuối tháng)/i.test(lower)) {
    return { blocked: false, transaction_date: null, date_status: "unknown" };
  }
  if (/hôm kia/i.test(lower)) {
    return { blocked: false, transaction_date: addDaysToIsoDate(REFERENCE_TODAY_VN, -2), date_status: "exact" };
  }
  if (/(hôm qua|sáng qua|chiều qua|tối qua)/i.test(lower)) {
    return { blocked: false, transaction_date: addDaysToIsoDate(REFERENCE_TODAY_VN, -1), date_status: "exact" };
  }
  return { blocked: false, transaction_date: REFERENCE_TODAY_VN, date_status: "exact" };
}

function predictB0(text) {
  const lower = text.toLowerCase();
  if (/(\s+rồi\s+|\s+và\s+mua\s+|\s+xong\s+|,\s*chiều\s+|,\s*trưa\s+|,\s*tối\s+)/i.test(text)) {
    return {
      outcome: "reject",
      reason_code: "MULTIPLE_TRANSACTIONS",
      transaction_type: "",
      amount_vnd: null,
      category: "",
      transaction_date: null,
      date_status: "unknown",
    };
  }
  let category = "";
  for (const [cat, kws] of B0_KEYWORDS) {
    if (kws.some((k) => lower.includes(k))) {
      category = cat;
      break;
    }
  }
  const transaction_type = /(lương|trợ cấp|học bổng|thưởng|hoàn tiền|bán\s+|thu về)/i.test(lower)
    ? "income"
    : "expense";
  const dateInfo = predictB0Date(lower);
  if (dateInfo.blocked) {
    return {
      outcome: "clarify",
      reason_code: "AMBIGUOUS_DATE",
      transaction_type,
      amount_vnd: null,
      category,
      transaction_date: null,
      date_status: "unknown",
    };
  }

  const numMatch = lower.match(/(\d+(?:[.,]\d{3})+|\d+\s*k|\d+\s*(?:ngàn|nghìn|cành|xị|lít|triệu|củ))/i);
  let amount_vnd = null;
  if (numMatch) {
    const token = numMatch[1];
    if (/(lít|chai|củ)/i.test(token) && /(xăng|nước|khoai)/i.test(lower)) {
      return {
        outcome: "clarify",
        reason_code: "AMBIGUOUS_SLANG",
        transaction_type,
        amount_vnd: null,
        category,
        transaction_date: dateInfo.transaction_date,
        date_status: dateInfo.date_status,
      };
    }
    const base = Number.parseInt(token.replace(/[^\d]/g, ""), 10);
    if (/triệu|củ/i.test(token)) amount_vnd = base * 1_000_000;
    else if (/xị|lít/i.test(token)) amount_vnd = base * 100_000;
    else if (/k|ngàn|nghìn|cành/i.test(token)) amount_vnd = base * 1_000;
    else amount_vnd = base;
  }
  if (amount_vnd === null) {
    return {
      outcome: "clarify",
      reason_code: "MISSING_AMOUNT",
      transaction_type,
      amount_vnd: null,
      category,
      transaction_date: dateInfo.transaction_date,
      date_status: dateInfo.date_status,
    };
  }
  return {
    outcome: "extract",
    reason_code: "OK",
    transaction_type,
    amount_vnd,
    category,
    transaction_date: dateInfo.transaction_date,
    date_status: dateInfo.date_status,
  };
}

// ============================================================================
// Gọi Cloudflare Workers AI (B1, B2, B3)
// ============================================================================

async function runSingleLlmCall(url, apiToken, payload) {
  const start = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const latencyMs = Date.now() - start;
  const json = await res.json().catch(() => ({}));
  if (
    res.status === 429 ||
    (Array.isArray(json?.errors) && json.errors.some((e) => e?.code === 3036))
  ) {
    throw new Error("PROVIDER_QUOTA_EXCEEDED");
  }
  if (!res.ok || !json?.success) {
    return { ok: false, latencyMs, rawResp: null };
  }
  return { ok: true, latencyMs, rawResp: json?.result?.response ?? null };
}

function tryExtractJsonObject(rawResp) {
  if (rawResp && typeof rawResp === "object" && !Array.isArray(rawResp)) return rawResp;
  if (typeof rawResp !== "string") return null;
  try {
    return JSON.parse(rawResp);
  } catch {
    const match = rawResp.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

async function callCloudflareLlm(mode, text, accountId, apiToken, model) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const systemPromptB3 = buildSystemPrompt(SEED_CATEGORIES);

  const messages =
    mode === "B1"
      ? [
          {
            role: "system",
            content:
              "Trích xuất giao dịch tiếng Việt thành JSON gồm transaction_type (expense/income), amount_vnd (số nguyên), date_expression, category_name và note ngắn gọn.",
          },
          { role: "user", content: text },
        ]
      : mode === "B2"
        ? [
            {
              role: "system",
              content: `Trả về JSON theo lược đồ. Danh mục whitelist: ${ALLOWED_CATEGORY_NAMES.join(", ")}.`,
            },
            { role: "user", content: buildUserPrompt(text) },
          ]
        : [
            { role: "system", content: systemPromptB3 },
            ...EXTRACTION_FEW_SHOT_MESSAGES,
            { role: "user", content: buildUserPrompt(text) },
          ];

  const payload =
    mode === "B1"
      ? { temperature: 0, messages }
      : {
          temperature: 0,
          messages,
          response_format: { type: "json_schema", json_schema: EXTRACTION_JSON_SCHEMA },
        };

  let totalLatency = 0;
  const first = await runSingleLlmCall(url, apiToken, payload);
  totalLatency += first.latencyMs;
  if (!first.ok) return { ok: false, latencyMs: totalLatency, pred: null };

  const obj = tryExtractJsonObject(first.rawResp);
  if (mode === "B1") {
    if (!obj) return { ok: false, latencyMs: totalLatency, pred: null };
    return {
      ok: true,
      latencyMs: totalLatency,
      pred: {
        outcome: obj.outcome ?? "extract",
        reason_code: obj.reason_code ?? "OK",
        transaction_type: obj.transaction_type ?? "",
        amount_vnd: typeof obj.amount_vnd === "number" ? Math.round(obj.amount_vnd) : null,
        category: obj.category_name ?? obj.category ?? "",
        transaction_date: null,
        date_status: "unknown",
        note: obj.note ?? "",
      },
    };
  }

  let validated = validateRawSchema(obj);
  if (!validated.ok && mode === "B3") {
    const retryPayload = {
      temperature: 0,
      messages: [
        ...messages,
        { role: "assistant", content: typeof first.rawResp === "string" ? first.rawResp : JSON.stringify(first.rawResp ?? {}) },
        { role: "user", content: buildRetryPrompt(validated.error) },
      ],
      response_format: { type: "json_schema", json_schema: EXTRACTION_JSON_SCHEMA },
    };
    const second = await runSingleLlmCall(url, apiToken, retryPayload);
    totalLatency += second.latencyMs;
    if (!second.ok) return { ok: false, latencyMs: totalLatency, pred: null };
    validated = validateRawSchema(tryExtractJsonObject(second.rawResp));
  }

  if (!validated.ok) return { ok: false, latencyMs: totalLatency, pred: null };
  return {
    ok: true,
    latencyMs: totalLatency,
    pred: mode === "B3" ? applyB3Rules(validated.data, text) : applyB2Rules(validated.data, text),
  };
}

// ============================================================================
// CSV, Metrics & Main
// ============================================================================

function loadDotEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseArgs(argv) {
  const args = { split: "edge", mode: "B0", limit: null, out: null, confirmFreeze: false };
  for (const token of argv) {
    if (token.startsWith("--split=")) args.split = token.slice(8).trim();
    else if (token.startsWith("--mode=")) args.mode = token.slice(7).trim().toUpperCase();
    else if (token.startsWith("--limit=")) args.limit = Number.parseInt(token.slice(8), 10);
    else if (token.startsWith("--out=")) args.out = token.slice(6).trim();
    else if (token === "--confirm-gate5-freeze") args.confirmFreeze = true;
  }
  return args;
}

function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      fields.push(current);
      current = "";
    } else current += ch;
  }
  fields.push(current);
  return fields;
}

function loadCsv(relPath) {
  const abs = path.resolve(process.cwd(), relPath);
  const raw = fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const row = {};
    header.forEach((h, i) => {
      row[h.trim()] = (vals[i] ?? "").trim();
    });
    return row;
  });
}

function resolveExpectedDate(dateRule) {
  if (dateRule === "T") return { date: REFERENCE_TODAY_VN, status: "exact" };
  if (dateRule === "T-1") return { date: addDaysToIsoDate(REFERENCE_TODAY_VN, -1), status: "exact" };
  if (dateRule === "T-2") return { date: addDaysToIsoDate(REFERENCE_TODAY_VN, -2), status: "exact" };
  if (dateRule === "UNKNOWN") return { date: null, status: "unknown" };
  return null;
}

function computeMacroF1(pairs) {
  const truthLabels = new Set(pairs.map((p) => p.truth).filter(Boolean));
  if (truthLabels.size === 0) return null;
  let sumF1 = 0;
  for (const label of truthLabels) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const { truth, pred } of pairs) {
      if (truth === label && pred === label) tp += 1;
      else if (truth !== label && pred === label) fp += 1;
      else if (truth === label && pred !== label) fn += 1;
    }
    const p = tp + fp > 0 ? tp / (tp + fp) : 0;
    const r = tp + fn > 0 ? tp / (tp + fn) : 0;
    sumF1 += p + r > 0 ? (2 * p * r) / (p + r) : 0;
  }
  return sumF1 / truthLabels.size;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

async function main() {
  loadDotEnvLocal();
  const args = parseArgs(process.argv.slice(2));
  if (!Object.prototype.hasOwnProperty.call(SPLIT_FILES, args.split)) {
    console.error(`Split không hợp lệ: "${args.split}". Chọn: dev | edge | oos | test`);
    process.exit(1);
  }
  if (!["B0", "B1", "B2", "B3"].includes(args.mode)) {
    console.error(`Mode không hợp lệ: "${args.mode}". Chọn: B0 | B1 | B2 | B3`);
    process.exit(1);
  }
  if (args.split === "test" && !args.confirmFreeze) {
    console.error(
      "CHẶN AN TOÀN (INV-10): Tập test đang bị khóa để tránh rò rỉ dữ liệu. Chỉ chạy đúng 1 lần tại Gate 5 khi truyền --confirm-gate5-freeze."
    );
    process.exit(1);
  }

  let rows = loadCsv(SPLIT_FILES[args.split]);
  if (Number.isInteger(args.limit) && args.limit > 0) {
    rows = rows.slice(0, args.limit);
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || "";
  const model =
    process.env.CLOUDFLARE_LLM_MODEL?.trim() ||
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

  if (args.mode !== "B0" && (!accountId || !apiToken)) {
    console.error(`Thiếu CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN cho chế độ ${args.mode}`);
    process.exit(1);
  }

  let aCorrect = 0;
  let aCorrectNoDate = 0;
  let bSafeClarifyReject = 0;
  let cWrongExtract = 0;
  let dTechError = 0;
  let amountExact = 0;
  let amountTotal = 0;
  let dateExact = 0;
  let dateTotal = 0;
  let catExact = 0;
  let catTotal = 0;
  let clarifyTruth = 0;
  let safeClarify = 0;
  let falseExtract = 0;
  let falseClarify = 0;
  const typePairs = [];
  const catPairs = [];
  const latencies = [];
  const details = [];

  for (const row of rows) {
    const text = row.prompt_text ?? row.gold_transcript ?? "";
    let pred = null;
    let latencyMs = 0;
    let techErr = false;

    if (args.mode === "B0") {
      pred = predictB0(text);
    } else {
      const resp = await callCloudflareLlm(args.mode, text, accountId, apiToken, model);
      latencyMs = resp.latencyMs;
      latencies.push(latencyMs);
      if (!resp.ok || !resp.pred) techErr = true;
      else pred = resp.pred;
    }

    const expectedAction = row.expected_action;
    const expectedAmt = row.amount_vnd ? Number.parseInt(row.amount_vnd, 10) : null;
    const expectedDateInfo = resolveExpectedDate(row.date_rule);

    if (!techErr && pred) {
      if (expectedAction === "clarify") {
        clarifyTruth += 1;
        if (pred.outcome === "clarify") safeClarify += 1;
        else if (pred.outcome === "extract") falseExtract += 1;
      } else if (expectedAction === "extract" && pred.outcome === "clarify") {
        falseClarify += 1;
      }
      if (expectedAction === "extract" && row.transaction_type) {
        typePairs.push({ truth: row.transaction_type, pred: pred.transaction_type || "none" });
      }
      if (expectedAction === "extract" && row.category) {
        catPairs.push({ truth: row.category, pred: pred.category || "none" });
      }
    }

    let group = "c_wrong_extract";
    let dateMatched = null;
    if (techErr || !pred) {
      dTechError += 1;
      group = "d_tech_error";
    } else if (expectedAction === "extract") {
      if (expectedAmt !== null) {
        amountTotal += 1;
        if (pred.amount_vnd === expectedAmt) amountExact += 1;
      }
      if (row.category) {
        catTotal += 1;
        if (pred.category === row.category) catExact += 1;
      }
      if (expectedDateInfo) {
        dateTotal += 1;
        dateMatched =
          pred.date_status === expectedDateInfo.status &&
          pred.transaction_date === expectedDateInfo.date;
        if (dateMatched) dateExact += 1;
      } else {
        dateMatched = true;
      }
      const matchedNoDate =
        pred.outcome === "extract" &&
        pred.amount_vnd === expectedAmt &&
        pred.transaction_type === row.transaction_type &&
        pred.category === row.category;
      if (matchedNoDate) aCorrectNoDate += 1;

      if (matchedNoDate && dateMatched) {
        aCorrect += 1;
        group = "a_correct";
      } else {
        cWrongExtract += 1;
      }
    } else if (pred.outcome === expectedAction) {
      bSafeClarifyReject += 1;
      group = "b_safe_clarify_reject";
    } else {
      cWrongExtract += 1;
    }

    details.push({
      id: row.id,
      expectedAction,
      predAction: pred?.outcome ?? null,
      expectedAmount: expectedAmt,
      predAmount: pred?.amount_vnd ?? null,
      expectedType: row.transaction_type || null,
      predType: pred?.transaction_type || null,
      expectedCategory: row.category || null,
      predCategory: pred?.category || null,
      expectedDate: expectedDateInfo?.date ?? null,
      expectedDateStatus: expectedDateInfo?.status ?? null,
      predDate: pred?.transaction_date ?? null,
      predDateStatus: pred?.date_status ?? null,
      dateMatched,
      group,
      latencyMs,
    });
  }

  const total = rows.length;
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const typeMacroF1 = computeMacroF1(typePairs);
  const catMacroF1 = computeMacroF1(catPairs);

  const summary = {
    mode: args.mode,
    split: args.split,
    model: args.mode === "B0" ? "rule-regex-v1" : model,
    reference_captured_at: REFERENCE_CAPTURED_AT,
    seed_categories_count: SEED_CATEGORIES.length,
    seed_mappings_count: SEED_MAPPINGS.length,
    n: total,
    a_correct: aCorrect,
    a_correct_without_date: aCorrectNoDate,
    b_safe_clarify_reject: bSafeClarifyReject,
    c_wrong_extract: cWrongExtract,
    d_tech_error: dTechError,
    amount_exact_match: amountTotal > 0 ? `${amountExact}/${amountTotal}` : null,
    date_exact_match: dateTotal > 0 ? `${dateExact}/${dateTotal}` : null,
    category_exact_match: catTotal > 0 ? `${catExact}/${catTotal}` : null,
    type_macro_f1: typeMacroF1 !== null ? Number(typeMacroF1.toFixed(4)) : null,
    category_macro_f1: catMacroF1 !== null ? Number(catMacroF1.toFixed(4)) : null,
    clarify_truth_count: clarifyTruth,
    safe_clarification_count: safeClarify,
    safe_clarification_rate: clarifyTruth > 0 ? Number((safeClarify / clarifyTruth).toFixed(4)) : null,
    false_extraction_count: falseExtract,
    false_clarification_count: falseClarify,
    latency_p50_ms: percentile(sortedLat, 50),
    latency_p95_ms: percentile(sortedLat, 95),
    timestamp: new Date().toISOString(),
  };

  console.log(`=== KẾT QUẢ ĐÁNH GIÁ ABLATION (${args.mode}) — SPLIT: ${args.split} (n=${total}) ===`);
  console.log(`  Seed synced                   : ${SEED_CATEGORIES.length} categories, ${SEED_MAPPINGS.length} mappings`);
  console.log(`  (a) Đúng hoàn toàn (kèm ngày) : ${aCorrect}/${total} (${((aCorrect / total) * 100).toFixed(1)}%) [không tính ngày: ${aCorrectNoDate}/${total}]`);
  console.log(`  (b) Làm rõ / từ chối đúng     : ${bSafeClarifyReject}/${total} (${((bSafeClarifyReject / total) * 100).toFixed(1)}%)`);
  console.log(`  (c) Trích xuất sai            : ${cWrongExtract}/${total} (${((cWrongExtract / total) * 100).toFixed(1)}%)`);
  console.log(`  (d) Lỗi kỹ thuật              : ${dTechError}/${total} (${((dTechError / total) * 100).toFixed(1)}%)`);
  if (amountTotal > 0) console.log(`  Amount Exact-match            : ${amountExact}/${amountTotal} (${((amountExact / amountTotal) * 100).toFixed(1)}%)`);
  if (dateTotal > 0) console.log(`  Date Exact-match              : ${dateExact}/${dateTotal} (${((dateExact / dateTotal) * 100).toFixed(1)}%)`);
  if (catTotal > 0) console.log(`  Category Exact-match          : ${catExact}/${catTotal} (${((catExact / catTotal) * 100).toFixed(1)}%)`);
  if (typeMacroF1 !== null) console.log(`  Type Macro-F1                 : ${(typeMacroF1 * 100).toFixed(1)}%`);
  if (catMacroF1 !== null) console.log(`  Category Macro-F1             : ${(catMacroF1 * 100).toFixed(1)}%`);
  if (clarifyTruth > 0) {
    console.log(`  Safe-clarification            : ${safeClarify}/${clarifyTruth} (${((safeClarify / clarifyTruth) * 100).toFixed(1)}%) | false-extract=${falseExtract} | false-clarify=${falseClarify}`);
  }
  if (sortedLat.length > 0) console.log(`  Latency p50 / p95             : ${summary.latency_p50_ms}ms / ${summary.latency_p95_ms}ms`);

  if (args.out) {
    const outPath = path.resolve(process.cwd(), args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify({ summary, details }, null, 2), "utf8");
    console.log(`  Đã lưu báo cáo JSON: ${args.out}`);
  }
}

main().catch((err) => {
  console.error("Lỗi chạy đánh giá:", err?.message || err);
  process.exit(1);
});
