#!/usr/bin/env node
/**
 * Script tổng hợp số liệu khảo sát người dùng AB/BA (RQ3) từ các file `rq3-study-*.csv`
 * xuất ra từ trang `/app/study` (docs/USER_STUDY_PROTOCOL.md §7).
 *
 * Ví dụ:
 *   node scripts/aggregate-user-study.mjs --sample
 *   node scripts/aggregate-user-study.mjs --dir=./study_exports
 */

import fs from "node:fs";
import path from "node:path";

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = lines[0].split(",").map((h) => h.replace(/^"|"$/g, "").trim());
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.replace(/^"|"$/g, "").trim());
    const row = {};
    header.forEach((h, i) => { row[h] = vals[i] ?? ""; });
    return row;
  });
}

function stats(arr) {
  if (arr.length === 0) return { n: 0, median: 0, iqr: 0, mean: 0, sd: 0, min: 0, max: 0 };
  const s = [...arr].sort((a, b) => a - b);
  const n = s.length;
  const mean = s.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(s.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n);
  const q = (p) => {
    const idx = (n - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return s[lo] + (s[hi] - s[lo]) * (idx - lo);
  };
  return {
    n,
    median: q(0.5),
    iqr: q(0.75) - q(0.25),
    mean,
    sd,
    min: s[0],
    max: s[n - 1],
  };
}

function main() {
  const args = process.argv.slice(2);
  const isSample = args.includes("--sample");
  const dirArg = args.find((a) => a.startsWith("--dir="))?.slice(6).trim();

  let rows = [];
  if (isSample) {
    console.log("=== CHẾ ĐỘ KIỂM TRA ĐỊNH DẠNG (--sample, KHÔNG phải số liệu thật) ===");
    rows = [
      { method: "manual", completion_time_ms: "18000", action_count: "9", ai_wait_ms: "0", edit_count: "0", tech_error_count: "0", field_accuracy: "1" },
      { method: "manual", completion_time_ms: "21500", action_count: "10", ai_wait_ms: "0", edit_count: "0", tech_error_count: "0", field_accuracy: "1" },
      { method: "voice", completion_time_ms: "11200", action_count: "4", ai_wait_ms: "2800", edit_count: "0", tech_error_count: "0", field_accuracy: "1" },
      { method: "voice", completion_time_ms: "14500", action_count: "5", ai_wait_ms: "3100", edit_count: "1", tech_error_count: "0", field_accuracy: "1" },
    ];
  } else if (dirArg) {
    const absDir = path.resolve(process.cwd(), dirArg);
    const files = fs.readdirSync(absDir).filter((f) => f.endsWith(".csv"));
    for (const f of files) {
      rows.push(...parseCsv(fs.readFileSync(path.join(absDir, f), "utf8")));
    }
  } else {
    console.error("Dùng --sample hoặc --dir=<thu-muc-chua-file-csv-rq3>.");
    process.exit(1);
  }

  for (const method of ["manual", "voice"]) {
    const subset = rows.filter((r) => r.method === method);
    const t = stats(subset.map((r) => Number(r.completion_time_ms || 0) / 1000));
    const a = stats(subset.map((r) => Number(r.action_count || 0)));
    const acc = subset.length
      ? ((subset.filter((r) => r.field_accuracy === "1").length / subset.length) * 100).toFixed(1)
      : "0.0";
    const errs = subset.reduce((s, r) => s + Number(r.tech_error_count || 0), 0);
    console.log(
      `| ${method === "manual" ? "Nhập tay" : "Giọng nói AI"} | ${t.n} | ${t.median.toFixed(1)} (${t.iqr.toFixed(1)}) | ${t.mean.toFixed(1)} ± ${t.sd.toFixed(1)} | ${a.median.toFixed(1)} (${a.iqr.toFixed(1)}) | ${acc}% | ${errs} |`
    );
  }
}

main();
