#!/usr/bin/env node
/**
 * Script đánh giá tầng STT (RQ1) trên bộ clip âm thanh thật (TEST_PLAN.md §5.3).
 * - Tính WER trên âm tiết tiếng Việt và CER (chữ thường, bỏ dấu câu, KHÔNG quy đổi số bằng chữ).
 * - KHÓA CỨNG: TỪ CHỐI chạy khi tên manifest chứa "test" nếu thiếu `--confirm-gate5-freeze`.
 *
 * Ví dụ:
 *   node scripts/eval-stt-audio.mjs --dry-run
 *   node scripts/eval-stt-audio.mjs --manifest=data/clips_dev.csv --audio-dir=./audio_dev --out=data/eval_results/stt_dev.json
 */

import fs from "node:fs";
import path from "node:path";

const STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
const STT_PROMPT =
  "Sáng nay ăn phở bốn lăm ngàn, uống ly cà phê mười ngàn, quất ly trà sữa Highlands ba lăm cành. Hôm qua đổ xăng năm mươi ngàn, gửi xe năm ngàn, đi Grab, mua đồ Shopee. Hôm kia đóng tiền điện, tiền nước, tiền trọ ba củ rưỡi. Tuần rồi nhận lương, hai xị, bốn lít, một triệu rưỡi.";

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

function normalizeForWer(text) {
  return text
    .toLowerCase()
    .replace(/[.,!?;:"'"""''()[\]{}\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function computeWer(ref, hyp) {
  const r = normalizeForWer(ref).split(" ").filter(Boolean);
  const h = normalizeForWer(hyp).split(" ").filter(Boolean);
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return levenshtein(r, h) / r.length;
}

function computeCer(ref, hyp) {
  const r = Array.from(normalizeForWer(ref));
  const h = Array.from(normalizeForWer(hyp));
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return levenshtein(r, h) / r.length;
}

function parseCsvLine(line) {
  const fields = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      fields.push(cur);
      cur = "";
    } else cur += ch;
  }
  fields.push(cur);
  return fields;
}

function parseArgs(argv) {
  const args = { manifest: null, audioDir: null, out: null, dryRun: false, confirmFreeze: false };
  for (const t of argv) {
    if (t.startsWith("--manifest=")) args.manifest = t.slice(11).trim();
    else if (t.startsWith("--audio-dir=")) args.audioDir = t.slice(12).trim();
    else if (t.startsWith("--out=")) args.out = t.slice(6).trim();
    else if (t === "--dry-run") args.dryRun = true;
    else if (t === "--confirm-gate5-freeze") args.confirmFreeze = true;
  }
  return args;
}

function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

async function main() {
  loadDotEnvLocal();
  const args = parseArgs(process.argv.slice(2));

  if (args.dryRun) {
    const ref = "Sáng nay ăn phở bò bốn lăm ngàn.";
    const hyp = "Sáng nay ăn phở bốn lăm ngàn";
    console.log("=== EVAL STT AUDIO — DRY RUN ===");
    console.log(`  Model: ${STT_MODEL}`);
    console.log(`  Sample WER: ${(computeWer(ref, hyp) * 100).toFixed(2)}% | CER: ${(computeCer(ref, hyp) * 100).toFixed(2)}%`);
    console.log("  Cột CSV manifest bắt buộc: clip_file,participant_code,difficulty,gold_transcript");
    process.exit(0);
  }

  if (!args.manifest || !args.audioDir) {
    console.error("Thiếu --manifest=<csv> hoặc --audio-dir=<dir> (hoặc dùng --dry-run).");
    process.exit(1);
  }
  if (/test/i.test(path.basename(args.manifest)) && !args.confirmFreeze) {
    console.error("CHẶN AN TOÀN (INV-10): Manifest tập test yêu cầu cờ --confirm-gate5-freeze.");
    process.exit(1);
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || "";
  if (!accountId || !apiToken) {
    console.error("Thiếu CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN trong .env.local.");
    process.exit(1);
  }

  const raw = fs.readFileSync(path.resolve(process.cwd(), args.manifest), "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    header.forEach((h, i) => { obj[h] = (vals[i] ?? "").trim(); });
    return obj;
  });

  const results = [];
  const latencies = [];
  for (const row of rows) {
    const audioPath = path.resolve(process.cwd(), args.audioDir, row.clip_file);
    const buf = fs.readFileSync(audioPath);
    const start = Date.now();
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${STT_MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: buf.toString("base64"),
        task: "transcribe",
        language: "vi",
        vad_filter: true,
        initial_prompt: STT_PROMPT,
      }),
    });
    const latencyMs = Date.now() - start;
    latencies.push(latencyMs);
    const json = await res.json().catch(() => ({}));
    if (res.status === 429 || (Array.isArray(json?.errors) && json.errors.some((e) => e?.code === 3036))) {
      console.error("PROVIDER_QUOTA_EXCEEDED — dừng đánh giá STT.");
      break;
    }
    const hyp = json?.result?.text ?? "";
    results.push({
      clip_file: row.clip_file,
      participant_code: row.participant_code,
      difficulty: row.difficulty,
      gold_transcript: row.gold_transcript,
      hypothesis: hyp,
      wer: computeWer(row.gold_transcript, hyp),
      cer: computeCer(row.gold_transcript, hyp),
      latencyMs,
    });
  }

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const summary = {
    model: STT_MODEL,
    n: results.length,
    mean_wer: Number(mean(results.map((r) => r.wer)).toFixed(4)),
    mean_cer: Number(mean(results.map((r) => r.cer)).toFixed(4)),
    latency_p50_ms: percentile(sortedLat, 50),
    latency_p95_ms: percentile(sortedLat, 95),
  };

  console.log("=== KẾT QUẢ ĐÁNH GIÁ STT (RQ1) ===", JSON.stringify(summary));
  if (args.out) {
    fs.mkdirSync(path.dirname(path.resolve(process.cwd(), args.out)), { recursive: true });
    fs.writeFileSync(path.resolve(process.cwd(), args.out), JSON.stringify({ summary, results }, null, 2), "utf8");
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
