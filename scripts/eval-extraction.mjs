#!/usr/bin/env node
/**
 * Script đánh giá AI & Ablation (B0 -> B3) theo giao thức TEST_PLAN.md §5 (INV-10).
 * - Hỗ trợ `--split=dev|edge|oos|test`, `--mode=B0|B1|B2|B3`, `--limit=N`, `--out=<file.json>`.
 * - Tính đầy đủ: 4 nhóm (a)/(b)/(c)/(d), Amount/Category Exact-match, Macro-F1 (type & category),
 *   Clarification metrics (safe-clarification rate, false-extraction, false-clarification), latency p50/p95.
 * - KHÓA CỨNG: TỪ CHỐI chạy `--split=test` nếu không truyền `--confirm-gate5-freeze`.
 */

import fs from "node:fs";
import path from "node:path";

const SPLIT_FILES = {
  dev: "data/sentence_bank_dev.csv",
  edge: "data/edge_cases_50.csv",
  oos: "data/oos_cases_20.csv",
  test: "data/sentence_bank_test.csv",
};

const ALLOWED_CATEGORIES = [
  "Ăn uống",
  "Di chuyển",
  "Mua sắm",
  "Hóa đơn & Tiện ích",
  "Nhà ở & Sinh hoạt",
  "Sức khỏe",
  "Học tập",
  "Giải trí",
  "Chi khác",
  "Lương & Trợ cấp",
  "Thưởng & Quà tặng",
  "Thu khác",
];

const LEXICON = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "config/lexicon_v1.json"), "utf8")
);

const SCHEMA_V1 = {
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
    outcome: { type: "string", enum: ["extract", "clarify", "reject"] },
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
    transaction_type: { type: ["string", "null"], enum: ["expense", "income", null] },
    amount_raw: { type: ["string", "null"] },
    amount_vnd: { type: ["integer", "null"], minimum: 1 },
    date_expression: { type: ["string", "null"] },
    category_name: { type: ["string", "null"] },
    merchant: { type: ["string", "null"] },
    keyword: { type: ["string", "null"] },
    note: { type: ["string", "null"] },
    clarification_question: { type: ["string", "null"] },
  },
};

const SYSTEM_B3 = [
  "Bạn là bộ trích xuất giao dịch tài chính cá nhân tiếng Việt cho ứng dụng Ví Thông Minh.",
  "Đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo lược đồ.",
  '1. >=2 giao dịch -> outcome="reject", reason_code="MULTIPLE_TRANSACTIONS". Không phải giao dịch -> outcome="reject", reason_code="NOT_A_TRANSACTION".',
  '2. Thiếu tiền hoặc 0đ -> clarify/MISSING_AMOUNT. Thiếu loại (vd: "có khoản 500 ngàn liên quan tới anh Hùng") -> clarify/MISSING_TYPE. Từ lóng mơ hồ ("2 lít xăng", "3 chai nước", "mấy xị") -> clarify/AMBIGUOUS_SLANG. Ngày tương lai ("ngày mai", "tuần sau") -> clarify/AMBIGUOUS_DATE.',
  '3. "ngàn"/"nghìn"/"k"/"cành"=x1.000; "xị"/"lít"=x100.000; "triệu"/"củ"/"chai"=x1.000.000.',
  `4. category_name thuộc: ${ALLOWED_CATEGORIES.join(", ")} (hoặc null).`,
].join("\n");

const FEW_SHOT_B3 = [
  { role: "user", content: 'Transcript: "Sáng nay đá tô phở hết 25 cành"' },
  { role: "assistant", content: JSON.stringify({ outcome: "extract", reason_code: "OK", transaction_type: "expense", amount_raw: "25 cành", amount_vnd: 25000, date_expression: "sáng nay", category_name: "Ăn uống", merchant: null, keyword: "phở", note: "Ăn phở sáng", clarification_question: null }) },
  { role: "user", content: 'Transcript: "Sáng nay ăn bún bò với bạn"' },
  { role: "assistant", content: JSON.stringify({ outcome: "clarify", reason_code: "MISSING_AMOUNT", transaction_type: "expense", amount_raw: null, amount_vnd: null, date_expression: "sáng nay", category_name: "Ăn uống", merchant: null, keyword: "bún bò", note: "Ăn bún bò", clarification_question: "Hết bao nhiêu tiền?" }) },
  { role: "user", content: 'Transcript: "Hôm qua đổ hai lít xăng"' },
  { role: "assistant", content: JSON.stringify({ outcome: "clarify", reason_code: "AMBIGUOUS_SLANG", transaction_type: "expense", amount_raw: "hai lít", amount_vnd: null, date_expression: "hôm qua", category_name: "Di chuyển", merchant: null, keyword: "đổ xăng", note: "Đổ xăng", clarification_question: "Hết bao nhiêu tiền VND?" }) },
  { role: "user", content: 'Transcript: "Sáng ăn phở 45k, trưa uống cà phê 30k"' },
  { role: "assistant", content: JSON.stringify({ outcome: "reject", reason_code: "MULTIPLE_TRANSACTIONS", transaction_type: null, amount_raw: null, amount_vnd: null, date_expression: null, category_name: null, merchant: null, keyword: null, note: null, clarification_question: null }) },
];

const DEFAULT_MERCHANT_MAP = [
  ["grabfood", "Ăn uống"],
  ["shopeefood", "Ăn uống"],
  ["highlands", "Ăn uống"],
  ["phúc long", "Ăn uống"],
  ["circle k", "Ăn uống"],
  ["grab", "Di chuyển"],
  ["xanh sm", "Di chuyển"],
  ["shopee", "Mua sắm"],
  ["lazada", "Mua sắm"],
  ["tiki", "Mua sắm"],
  ["long châu", "Sức khỏe"],
  ["pharmacity", "Sức khỏe"],
  ["fahasa", "Học tập"],
  ["cgv", "Giải trí"],
  ["spotify", "Giải trí"],
  ["netflix", "Giải trí"],
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasViPhrase(text, phrase) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(phrase)}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

function applyB3PostCheck(text, pred) {
  if (!pred || pred.outcome === "reject") return pred;
  const lower = text.toLowerCase();

  // Ambiguous slang guard synced with config/lexicon_v1.json
  for (const slang of LEXICON.slang_units) {
    if (!hasViPhrase(lower, slang.token)) continue;
    const matchedNoun = slang.ambiguous_context_nouns.find((n) => hasViPhrase(lower, n));
    if (matchedNoun) {
      return { ...pred, outcome: "clarify", reason_code: "AMBIGUOUS_SLANG", amount_vnd: null };
    }
  }
  for (const vague of LEXICON.vague_quantifiers_triggering_clarify) {
    if (hasViPhrase(lower, vague) && LEXICON.slang_units.some((s) => hasViPhrase(lower, s.token))) {
      return { ...pred, outcome: "clarify", reason_code: "AMBIGUOUS_SLANG", amount_vnd: null };
    }
  }
  // Future date guard
  for (const fut of ["ngày mai", "tuần sau", "tuần tới", "tháng sau"]) {
    if (hasViPhrase(lower, fut)) {
      return { ...pred, outcome: "clarify", reason_code: "AMBIGUOUS_DATE" };
    }
  }
  // Merchant priority override when LLM category is missing/invalid
  if (pred.category && !ALLOWED_CATEGORIES.includes(pred.category)) {
    const merchantHit = DEFAULT_MERCHANT_MAP.find(([p]) => hasViPhrase(lower, p));
    pred.category = merchantHit ? merchantHit[1] : pred.transaction_type === "income" ? "Thu khác" : "Chi khác";
  }
  return pred;
}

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

function predictB0(text) {
  const lower = text.toLowerCase();
  if (/(\s+rồi\s+|\s+và\s+mua\s+|\s+xong\s+|,\s*chiều\s+|,\s*trưa\s+|,\s*tối\s+)/i.test(text)) {
    return { outcome: "reject", reason_code: "MULTIPLE_TRANSACTIONS", transaction_type: "", amount_vnd: null, category: "" };
  }
  let category = "";
  for (const [cat, kws] of B0_KEYWORDS) {
    if (kws.some((k) => lower.includes(k))) {
      category = cat;
      break;
    }
  }
  const transaction_type = /(lương|trợ cấp|học bổng|thưởng|hoàn tiền|bán\s+|thu về)/i.test(lower) ? "income" : "expense";
  const numMatch = lower.match(/(\d+(?:[.,]\d{3})+|\d+\s*k|\d+\s*(?:ngàn|nghìn|cành|xị|lít|triệu|củ))/i);
  let amount_vnd = null;
  if (numMatch) {
    const token = numMatch[1];
    if (/(lít|chai|củ)/i.test(token) && /(xăng|nước|khoai)/i.test(lower)) {
      return { outcome: "clarify", reason_code: "AMBIGUOUS_SLANG", transaction_type, amount_vnd: null, category };
    }
    const base = Number.parseInt(token.replace(/[^\d]/g, ""), 10);
    if (/triệu|củ/i.test(token)) amount_vnd = base * 1_000_000;
    else if (/xị|lít/i.test(token)) amount_vnd = base * 100_000;
    else if (/k|ngàn|nghìn|cành/i.test(token)) amount_vnd = base * 1_000;
    else amount_vnd = base;
  }
  if (amount_vnd === null) {
    return { outcome: "clarify", reason_code: "MISSING_AMOUNT", transaction_type, amount_vnd: null, category };
  }
  return { outcome: "extract", reason_code: "OK", transaction_type, amount_vnd, category };
}

async function callCloudflareLlm(mode, text, accountId, apiToken, model) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const messages =
    mode === "B1"
      ? [
          { role: "system", content: "Trích xuất loại (expense/income), số tiền VND, ngày, danh mục và ghi chú ngắn gọn." },
          { role: "user", content: text },
        ]
      : mode === "B2"
        ? [
            { role: "system", content: `Trả về JSON theo lược đồ. Danh mục: ${ALLOWED_CATEGORIES.join(", ")}.` },
            { role: "user", content: `Transcript: "${text}"` },
          ]
        : [
            { role: "system", content: SYSTEM_B3 },
            ...FEW_SHOT_B3,
            { role: "user", content: `Transcript: "${text}"` },
          ];

  const payload =
    mode === "B1"
      ? { temperature: 0, messages }
      : { temperature: 0, messages, response_format: { type: "json_schema", json_schema: SCHEMA_V1 } };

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
    return { ok: false, latencyMs, pred: null };
  }
  const rawResp = json?.result?.response;
  let obj = null;
  if (rawResp && typeof rawResp === "object") obj = rawResp;
  else if (typeof rawResp === "string") {
    try {
      obj = JSON.parse(rawResp);
    } catch {
      obj = null;
    }
  }
  if (!obj || typeof obj !== "object") {
    return { ok: false, latencyMs, pred: null };
  }
  const rawPred = {
    outcome: obj.outcome ?? "extract",
    reason_code: obj.reason_code ?? "OK",
    transaction_type: obj.transaction_type ?? "",
    amount_vnd: typeof obj.amount_vnd === "number" ? obj.amount_vnd : null,
    category: obj.category_name ?? "",
  };
  return {
    ok: true,
    latencyMs,
    pred: mode === "B3" ? applyB3PostCheck(text, rawPred) : rawPred,
  };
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
  let bSafeClarifyReject = 0;
  let cWrongExtract = 0;
  let dTechError = 0;
  let amountExact = 0;
  let amountTotal = 0;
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
      if (
        pred.outcome === "extract" &&
        pred.amount_vnd === expectedAmt &&
        pred.transaction_type === row.transaction_type &&
        pred.category === row.category
      ) {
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
    n: total,
    a_correct: aCorrect,
    b_safe_clarify_reject: bSafeClarifyReject,
    c_wrong_extract: cWrongExtract,
    d_tech_error: dTechError,
    amount_exact_match: amountTotal > 0 ? `${amountExact}/${amountTotal}` : null,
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
  console.log(`  (a) Trích xuất đúng hoàn toàn : ${aCorrect}/${total} (${((aCorrect / total) * 100).toFixed(1)}%)`);
  console.log(`  (b) Làm rõ / từ chối đúng     : ${bSafeClarifyReject}/${total} (${((bSafeClarifyReject / total) * 100).toFixed(1)}%)`);
  console.log(`  (c) Trích xuất sai            : ${cWrongExtract}/${total} (${((cWrongExtract / total) * 100).toFixed(1)}%)`);
  console.log(`  (d) Lỗi kỹ thuật              : ${dTechError}/${total} (${((dTechError / total) * 100).toFixed(1)}%)`);
  if (amountTotal > 0) console.log(`  Amount Exact-match            : ${amountExact}/${amountTotal} (${((amountExact / amountTotal) * 100).toFixed(1)}%)`);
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
