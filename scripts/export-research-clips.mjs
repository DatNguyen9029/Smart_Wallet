#!/usr/bin/env node
/**
 * Theo dõi tiến độ và xuất bộ clip giọng nói nghiên cứu từ schema `research` & bucket private `research-audio`.
 * Tuân thủ D-11 (tách dev/test speaker-disjoint), D-15 (chỉ xuất mẫu còn đồng thuận B, không ghi log secret/signed URL)
 * và INV-10 (khóa xuất tập test bằng `--allow-test-export`).
 *
 * Ví dụ:
 *   npm run export:research -- --status
 *   npm run export:research -- --split=dev
 *   npm run export:research -- --split=test --allow-test-export
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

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
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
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
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      fields.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function escapeCsvCell(value) {
  const s = value == null ? "" : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function loadPromptMap() {
  const map = new Map();
  const files = [
    "data/sentence_bank_dev.csv",
    "data/sentence_bank_test.csv",
    "data/oos_cases_20.csv",
  ];
  for (const rel of files) {
    const full = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(full)) continue;
    const lines = fs
      .readFileSync(full, "utf8")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;
    const header = parseCsvLine(lines[0]).map((h) => h.trim());
    const idIdx = header.indexOf("id");
    const promptIdx = header.indexOf("prompt_text");
    if (idIdx === -1 || promptIdx === -1) continue;
    for (const line of lines.slice(1)) {
      const cols = parseCsvLine(line);
      const id = cols[idIdx]?.trim();
      const prompt = cols[promptIdx]?.trim() ?? "";
      if (id) map.set(id, prompt);
    }
  }
  return map;
}

function inferExtension(actualMime, storagePath) {
  const mime = (actualMime || "").toLowerCase();
  if (mime.includes("wav")) return "wav";
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg") || mime.includes("opus")) return "ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  const ext = path.extname(storagePath || "").replace(/^\./, "").toLowerCase();
  return ext || "bin";
}

function parseArgs(argv) {
  const args = {
    status: false,
    split: "dev",
    audioDir: null,
    out: null,
    allowTestExport: false,
  };
  for (const token of argv) {
    if (token === "--status") args.status = true;
    else if (token === "--allow-test-export") args.allowTestExport = true;
    else if (token.startsWith("--split=")) args.split = token.slice(8).trim().toLowerCase();
    else if (token.startsWith("--audio-dir=")) args.audioDir = token.slice(12).trim();
    else if (token.startsWith("--out=")) args.out = token.slice(6).trim();
  }
  return args;
}

function countBy(items, getKey) {
  const counts = {};
  for (const item of items) {
    const k = getKey(item) || "unknown";
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

async function runStatus(rsb) {
  const [pRes, cRes, tRes, sRes] = await Promise.all([
    rsb
      .from("participants")
      .select("participant_code,split,consent_research_accepted,withdrawn_at"),
    rsb
      .from("clips")
      .select("clip_code,participant_code,split,difficulty,storage_path,gold_transcript,deleted_at")
      .is("deleted_at", null),
    rsb.from("user_study_trials").select("user_code,method", { count: "exact" }),
    rsb.from("user_study_surveys").select("user_code,order_group", { count: "exact" }),
  ]);

  if (pRes.error) throw new Error(`Lỗi đọc research.participants: ${pRes.error.message}`);
  if (cRes.error) throw new Error(`Lỗi đọc research.clips: ${cRes.error.message}`);
  if (tRes.error) throw new Error(`Lỗi đọc research.user_study_trials: ${tRes.error.message}`);
  if (sRes.error) throw new Error(`Lỗi đọc research.user_study_surveys: ${sRes.error.message}`);

  const activeParticipants = (pRes.data ?? []).filter(
    (p) => !p.withdrawn_at && p.consent_research_accepted
  );
  const withdrawnCount = (pRes.data ?? []).filter((p) => Boolean(p.withdrawn_at)).length;
  const activeParticipantCodes = new Set(activeParticipants.map((p) => p.participant_code));
  const activeClips = (cRes.data ?? []).filter(
    (c) => activeParticipantCodes.has(c.participant_code) && Boolean(c.storage_path)
  );
  const labeledClips = activeClips.filter((c) => Boolean(c.gold_transcript?.trim()));

  const pBySplit = countBy(activeParticipants, (p) => p.split);
  const cBySplit = countBy(activeClips, (c) => c.split);
  const cByDiff = countBy(activeClips, (c) => c.difficulty);

  const studyUsers = new Set([
    ...(tRes.data ?? []).map((t) => t.user_code),
    ...(sRes.data ?? []).map((s) => s.user_code),
  ]);

  console.log("=== TIẾN ĐỘ THU THẬP NGHIÊN CỨU (SUPABASE `research`) ===");
  console.log(
    `Người tham gia còn hiệu lực (đồng thuận B): ${activeParticipants.length} (đã rút: ${withdrawnCount})`
  );
  console.log(
    `  - dev:   ${pBySplit.dev || 0}/5 người | ${cBySplit.dev || 0}/50 clip`
  );
  console.log(
    `  - test:  ${pBySplit.test || 0}/5 người | ${cBySplit.test || 0}/50 clip`
  );
  if (pBySplit.pilot || cBySplit.pilot) {
    console.log(`  - pilot: ${pBySplit.pilot || 0} người | ${cBySplit.pilot || 0} clip`);
  }
  if (cBySplit.oos) {
    console.log(`  - oos:   ${cBySplit.oos} clip`);
  }
  console.log(
    `Clip có audio lưu trữ: ${activeClips.length} | đã có gold_transcript: ${labeledClips.length}`
  );
  console.log(`Phân bố độ khó: ${JSON.stringify(cByDiff)}`);
  console.log(
    `Khảo sát AB/BA (RQ3): ${studyUsers.size} người | ${tRes.count ?? 0} lượt thử | ${sRes.count ?? 0} phiếu khảo sát`
  );
}

async function runExport(sb, rsb, args) {
  if (!["dev", "test", "pilot"].includes(args.split)) {
    throw new Error(`--split không hợp lệ: "${args.split}". Chỉ hỗ trợ dev | test | pilot.`);
  }
  if (args.split === "test" && !args.allowTestExport) {
    console.error(
      "CHẶN AN TOÀN (INV-10): Xuất tập test giữ kín yêu cầu cờ --allow-test-export."
    );
    process.exit(1);
  }

  const audioDir = path.resolve(process.cwd(), args.audioDir || `data/audio_${args.split}`);
  const outCsv = path.resolve(process.cwd(), args.out || `data/clips_${args.split}.csv`);

  const { data: participants, error: pErr } = await rsb
    .from("participants")
    .select("participant_code,split,consent_research_accepted,withdrawn_at")
    .eq("consent_research_accepted", true)
    .is("withdrawn_at", null);
  if (pErr) throw new Error(`Lỗi đọc research.participants: ${pErr.message}`);

  const activeCodes = new Set((participants ?? []).map((p) => p.participant_code));
  const { data: clips, error: cErr } = await rsb
    .from("clips")
    .select(
      "clip_code,participant_code,sentence_id,split,difficulty,actual_mime,duration_ms,size_bytes,storage_path,gold_transcript,created_at"
    )
    .eq("split", args.split)
    .is("deleted_at", null)
    .not("storage_path", "is", null)
    .order("created_at", { ascending: true });
  if (cErr) throw new Error(`Lỗi đọc research.clips: ${cErr.message}`);

  const eligibleClips = (clips ?? []).filter((c) => activeCodes.has(c.participant_code));
  if (eligibleClips.length === 0) {
    console.log(`Chưa có clip nào đủ điều kiện xuất cho split="${args.split}".`);
    return;
  }

  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(path.dirname(outCsv), { recursive: true });

  const promptMap = loadPromptMap();
  const rows = [
    [
      "clip_file",
      "participant_code",
      "sentence_id",
      "split",
      "difficulty",
      "actual_mime",
      "duration_ms",
      "size_bytes",
      "prompt_text",
      "gold_transcript",
    ].join(","),
  ];

  let downloaded = 0;
  let failed = 0;

  for (const clip of eligibleClips) {
    const ext = inferExtension(clip.actual_mime, clip.storage_path);
    const clipFile = `${clip.clip_code}.${ext}`;
    const targetPath = path.join(audioDir, clipFile);

    const { data: blob, error: dlErr } = await sb.storage
      .from("research-audio")
      .download(clip.storage_path);

    if (dlErr || !blob) {
      failed += 1;
      console.error(`  LỖI tải ${clip.clip_code}: ${dlErr?.message || "blob rỗng"}`);
      continue;
    }

    const buf = Buffer.from(await blob.arrayBuffer());
    fs.writeFileSync(targetPath, buf);
    downloaded += 1;

    rows.push(
      [
        clipFile,
        clip.participant_code,
        clip.sentence_id,
        clip.split,
        clip.difficulty,
        clip.actual_mime,
        clip.duration_ms,
        clip.size_bytes,
        promptMap.get(clip.sentence_id) ?? "",
        clip.gold_transcript ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  fs.writeFileSync(outCsv, "\uFEFF" + rows.join("\r\n") + "\r\n", "utf8");
  console.log(`=== HOÀN TẤT XUẤT SPLIT "${args.split}" ===`);
  console.log(`  Đã tải: ${downloaded}/${eligibleClips.length} file -> ${audioDir}`);
  if (failed > 0) console.log(`  Lỗi tải: ${failed}`);
  console.log(`  Manifest CSV (UTF-8 BOM): ${outCsv}`);
  console.log(
    "  Lưu ý (TEST_PLAN.md §5.2): điền cột gold_transcript bằng tay từ audio thật trước khi chạy eval:stt."
  );
}

async function main() {
  loadDotEnvLocal();
  const args = parseArgs(process.argv.slice(2));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local.");
    process.exit(1);
  }

  const sb = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const rsb = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "research" },
  });

  if (args.status) {
    await runStatus(rsb);
  } else {
    await runExport(sb, rsb, args);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
