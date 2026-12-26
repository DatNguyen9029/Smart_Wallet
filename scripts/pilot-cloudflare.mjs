#!/usr/bin/env node
/**
 * Script Pilot Gate 1 cho Cloudflare Workers AI Free (P-01, P-02).
 * - Không phụ thuộc thư viện ngoài (chạy trực tiếp bằng Node.js 24).
 * - Đọc .env.local nếu có (không ghi đè process.env, KHÔNG in API token ra log).
 *
 * Cách dùng:
 *   npm run pilot:cf                                      (mặc định: test LLM JSON Mode)
 *   node scripts/pilot-cloudflare.mjs --mode=llm --model=@cf/meta/llama-3.3-70b-instruct-fp8-fast
 *   node scripts/pilot-cloudflare.mjs --mode=stt --file=./sample.webm
 */

import fs from "node:fs";
import path from "node:path";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB (INV-09)

const DEFAULT_LLM_MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
];

const DEFAULT_STT_MODELS = [
  "@cf/openai/whisper-large-v3-turbo",
];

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

const PILOT_LLM_SENTENCES = [
  {
    id: "extract_clear",
    text: "Sáng nay ăn phở bò bốn lăm ngàn",
    expectedOutcome: "extract",
  },
  {
    id: "extract_slang_merchant",
    text: "Tối qua đi trà sữa Highlands hết sáu lăm cành",
    expectedOutcome: "extract",
  },
  {
    id: "extract_vague_date",
    text: "Tuần rồi đóng tiền wifi hai trăm hai mươi ngàn",
    expectedOutcome: "extract",
  },
  {
    id: "clarify_missing_amount",
    text: "Sáng nay ăn bún bò với bạn",
    expectedOutcome: "clarify",
  },
  {
    id: "clarify_ambiguous_slang",
    text: "Hôm qua đổ hai lít xăng",
    expectedOutcome: "clarify",
  },
  {
    id: "reject_multiple",
    text: "Sáng ăn phở 45k, trưa uống cà phê 30k",
    expectedOutcome: "reject",
  },
];

// JSON Schema v1.0 đồng bộ với prompts/extraction_v1.md
const EXTRACTION_JSON_SCHEMA = {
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
};

const SYSTEM_PROMPT = [
  "Bạn là bộ trích xuất giao dịch tài chính cá nhân tiếng Việt cho ứng dụng Ví Thông Minh.",
  "Đọc MỘT câu transcript tiếng Việt và trả về DUY NHẤT một đối tượng JSON hợp lệ theo lược đồ.",
  "QUY TẮC:",
  "1. Chỉ 1 giao dịch/câu: >=2 giao dịch -> outcome='reject', reason_code='MULTIPLE_TRANSACTIONS'; không phải giao dịch -> outcome='reject', reason_code='NOT_A_TRANSACTION'.",
  "2. Thiếu số tiền hoặc 0đ -> outcome='clarify', reason_code='MISSING_AMOUNT', amount_vnd=null. Thiếu loại thu/chi -> outcome='clarify', reason_code='MISSING_TYPE'. Từ lóng mơ hồ/đơn vị vật lý ('2 lít xăng', '3 chai nước', '2 củ khoai', 'mấy xị', 'vài trăm cành') -> outcome='clarify', reason_code='AMBIGUOUS_SLANG', amount_vnd=null. Ngày tương lai -> outcome='clarify', reason_code='AMBIGUOUS_DATE'.",
  "3. Chú ý tiếng Việt: 'ngàn'/'nghìn'/'k'/'cành' = x1.000; 'xị'/'lít' (khi rõ ngữ cảnh tiền) = x100.000; 'triệu'/'củ'/'chai' (khi rõ ngữ cảnh tiền) = x1.000.000.",
  "4. Không đổi ngày tương đối sang YYYY-MM-DD, giữ nguyên cụm vào date_expression.",
  `5. category_name phải thuộc danh sách: ${ALLOWED_CATEGORIES.join(", ")} (hoặc null).`,
].join("\n");

const FEW_SHOT_MESSAGES = [
  { role: "user", content: 'Transcript: "Sáng nay ăn phở bò bốn lăm ngàn"' },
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
  { role: "user", content: 'Transcript: "Tối qua đi trà sữa Highlands hết sáu lăm cành"' },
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
  { role: "user", content: 'Transcript: "Tuần rồi đóng tiền wifi hai trăm hai mươi ngàn"' },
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
  { role: "user", content: 'Transcript: "Sáng nay ăn bún bò với bạn"' },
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
  { role: "user", content: 'Transcript: "Hôm qua đổ hai lít xăng"' },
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
      clarification_question: "Bạn đổ 2 lít xăng hết tổng cộng bao nhiêu tiền VND?",
    }),
  },
  { role: "user", content: 'Transcript: "Sáng ăn phở 45k, trưa uống cà phê 30k"' },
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

function loadDotEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  const args = { mode: "llm", model: null, file: null };
  for (const token of argv) {
    if (token.startsWith("--mode=")) {
      args.mode = token.slice("--mode=".length).trim();
    } else if (token.startsWith("--model=")) {
      args.model = token.slice("--model=".length).trim();
    } else if (token.startsWith("--file=")) {
      args.file = token.slice("--file=".length).trim();
    }
  }
  return args;
}

function isQuotaError(status, json) {
  if (status === 429) return true;
  const errors = Array.isArray(json?.errors) ? json.errors : [];
  return errors.some(
    (e) =>
      e?.code === 3036 ||
      String(e?.message || "").toLowerCase().includes("quota") ||
      String(e?.message || "").toLowerCase().includes("daily free allocation")
  );
}

function isValidExtractionShape(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const required = EXTRACTION_JSON_SCHEMA.required;
  for (const key of required) {
    if (!(key in obj)) return false;
  }
  if (!["extract", "clarify", "reject"].includes(obj.outcome)) return false;
  if (
    !EXTRACTION_JSON_SCHEMA.properties.reason_code.enum.includes(
      obj.reason_code
    )
  ) {
    return false;
  }
  return true;
}

async function runCloudflareModel({ accountId, apiToken, model, body }) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const start = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const latencyMs = Date.now() - start;
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, latencyMs, json };
}

async function pilotLlm({ accountId, apiToken, modelFilter }) {
  const models = modelFilter ? [modelFilter] : DEFAULT_LLM_MODELS;
  console.log("=== PILOT LLM (JSON Mode — SCHEMA v1.0) ===");

  for (const model of models) {
    console.log(`\nModel: ${model}`);
    let validJsonCount = 0;
    let matchedOutcomeCount = 0;
    const latencies = [];

    for (const sample of PILOT_LLM_SENTENCES) {
      const { status, ok, latencyMs, json } = await runCloudflareModel({
        accountId,
        apiToken,
        model,
        body: {
          temperature: 0,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...FEW_SHOT_MESSAGES,
            { role: "user", content: `Transcript: "${sample.text}"` },
          ],
          response_format: {
            type: "json_schema",
            json_schema: EXTRACTION_JSON_SCHEMA,
          },
        },
      });
      latencies.push(latencyMs);

      if (isQuotaError(status, json)) {
        console.error(
          `  [503 PROVIDER_QUOTA_EXCEEDED] Hết hạn mức miễn phí Cloudflare hôm nay (HTTP ${status}). Dừng pilot.`
        );
        return;
      }

      if (!ok || !json?.success) {
        const msg = json?.errors?.[0]?.message || `HTTP ${status}`;
        console.log(`  [${sample.id}] FAIL (${latencyMs}ms) — ${msg}`);
        continue;
      }

      const rawResponse = json?.result?.response;
      let parsed = null;
      if (rawResponse && typeof rawResponse === "object") {
        parsed = rawResponse;
      } else if (typeof rawResponse === "string") {
        try {
          parsed = JSON.parse(rawResponse);
        } catch {
          parsed = null;
        }
      }

      const valid = isValidExtractionShape(parsed);
      if (valid) validJsonCount += 1;
      const outcomeMatch = valid && parsed.outcome === sample.expectedOutcome;
      if (outcomeMatch) matchedOutcomeCount += 1;

      console.log(
        `  [${sample.id}] HTTP ${status} | ${latencyMs}ms | valid=${valid} | outcome=${parsed?.outcome ?? "invalid"} (kỳ vọng: ${sample.expectedOutcome}) | reason=${parsed?.reason_code ?? "-"} | amount=${parsed?.amount_vnd ?? "null"}`
      );
    }

    const avgMs =
      latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : 0;
    console.log(
      `Tổng kết ${model}: schema hợp lệ ${validJsonCount}/${PILOT_LLM_SENTENCES.length}, khớp outcome ${matchedOutcomeCount}/${PILOT_LLM_SENTENCES.length}, độ trễ TB ${avgMs}ms`
    );
  }
}

async function pilotStt({ accountId, apiToken, modelFilter, filePath }) {
  if (!filePath) {
    console.error(
      "Thiếu tham số --file=<duong-dan-audio.webm|.mp4>. Ví dụ: node scripts/pilot-cloudflare.mjs --mode=stt --file=./sample.webm"
    );
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    console.error(`Không tìm thấy file audio: ${resolved}`);
    process.exit(1);
  }

  const buffer = fs.readFileSync(resolved);
  if (buffer.length === 0) {
    console.error("File audio rỗng (AUDIO_EMPTY).");
    process.exit(1);
  }
  if (buffer.length > MAX_AUDIO_BYTES) {
    console.error(
      `File audio vượt giới hạn 2 MB (${buffer.length} bytes — AUDIO_TOO_LARGE).`
    );
    process.exit(1);
  }

  const audioBase64 = buffer.toString("base64");
  const models = modelFilter ? [modelFilter] : DEFAULT_STT_MODELS;
  console.log(
    `=== PILOT STT (file=${path.basename(resolved)}, size=${buffer.length} bytes) ===`
  );

  for (const model of models) {
    console.log(`\nModel: ${model}`);
    const { status, ok, latencyMs, json } = await runCloudflareModel({
      accountId,
      apiToken,
      model,
      body: {
        audio: audioBase64,
        language: "vi",
      },
    });

    if (isQuotaError(status, json)) {
      console.error(
        `  [503 PROVIDER_QUOTA_EXCEEDED] Hết hạn mức miễn phí Cloudflare hôm nay (HTTP ${status}). Dừng pilot.`
      );
      return;
    }

    if (!ok || !json?.success) {
      const msg = json?.errors?.[0]?.message || `HTTP ${status}`;
      console.log(`  FAIL (${latencyMs}ms) — ${msg}`);
      continue;
    }

    const transcript = json?.result?.text ?? "";
    console.log(`  HTTP ${status} | ${latencyMs}ms`);
    console.log(`  Transcript: "${transcript}"`);
  }
}

async function main() {
  loadDotEnvLocal();
  const args = parseArgs(process.argv.slice(2));

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || "";

  if (
    !accountId ||
    !apiToken ||
    accountId.includes("your-") ||
    apiToken.includes("your-")
  ) {
    console.log(
      [
        "Chưa phát hiện CLOUDFLARE_ACCOUNT_ID hoặc CLOUDFLARE_API_TOKEN trong .env.local.",
        "Hãy tạo tài khoản Cloudflare miễn phí (không gắn thẻ), lấy Account ID + API Token có quyền Workers AI,",
        "điền vào .env.local rồi chạy lại:",
        "  npm run pilot:cf",
        "  node scripts/pilot-cloudflare.mjs --mode=stt --file=./mau-ghi-am.webm",
      ].join("\n")
    );
    process.exit(0);
  }

  if (args.mode === "stt") {
    await pilotStt({
      accountId,
      apiToken,
      modelFilter: args.model,
      filePath: args.file,
    });
  } else if (args.mode === "llm") {
    await pilotLlm({ accountId, apiToken, modelFilter: args.model });
  } else {
    console.error(`Mode không hợp lệ: "${args.mode}". Chỉ hỗ trợ llm hoặc stt.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Lỗi chạy pilot Cloudflare:", err?.message || "Unknown error");
  process.exit(1);
});
