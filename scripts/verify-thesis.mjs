#!/usr/bin/env node
/**
 * Kiểm toán học thuật và kỹ thuật tự động cho bản thảo luận văn Ví Thông Minh:
 * - Quét 0 em-dash (\u2014), 0 "--" trong văn xuôi, 0 thẻ [VERIFY...]
 * - Kiểm tra mọi trích dẫn IEEE [n] đều nằm trong [1..52]
 * - Đối chiếu các con số Dev/OOS/Edge trong chuong_5_khung_thuc_nghiem.md với data/eval_results/*.json
 * - Kiểm tra đủ 21 tệp ảnh PNG trong docs/thesis/figures/
 * - Xác nhận khóa Gate 5 trên --split=test vẫn đang hoạt động (INV-10)
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const THESIS_DIR = path.resolve(process.cwd(), "docs/thesis");
const EVAL_DIR = path.resolve(process.cwd(), "data/eval_results");
const FIG_DIR = path.resolve(THESIS_DIR, "figures");

const MD_FILES = [
  "chuong_1_mo_dau.md",
  "chuong_2_co_so_ly_thuyet.md",
  "chuong_3_phan_tich_thiet_ke.md",
  "chuong_4_trien_khai_kiem_thu.md",
  "chuong_5_khung_thuc_nghiem.md",
  "chuong_6_ket_luan.md",
  "dac_ta_use_case.md",
  "tai_lieu_tham_khao.md",
  "phu_luc.md",
  "de_cuong_slide_va_hoi_dap_bao_ve.md",
  "phan_tich_dinh_vi_va_bao_ve_truoc_hoi_dong.md",
];

const EXPECTED_FIGURES = [
  "hinh_3_1_architecture.png",
  "hinh_3_2_uc_overview.png",
  "hinh_3_3_uc_ai_flow.png",
  "hinh_3_4_activity_ai.png",
  "hinh_3_5_sequence_confirm.png",
  "hinh_3_6_state_draft.png",
  "hinh_3_7_class_adapter.png",
  "hinh_3_8_erd_schemas.png",
  "hinh_3_9_uc_finance_core.png",
  "hinh_3_10_uc_admin_research.png",
  "hinh_3_11_activity_rules_engine.png",
  "hinh_3_12_activity_budget_csv.png",
  "hinh_3_13_sequence_auth_rls.png",
  "hinh_3_14_activity_research_consent.png",
  "hinh_4_1_wav_pipeline.png",
  "hinh_4_2_deployment_topology.png",
  "hinh_4_3_testing_pipeline.png",
  "hinh_5_1_eval_protocol.png",
  "hinh_5_2_dev_ablation.png",
  "hinh_5_3_oos_safety.png",
  "hinh_5_4_abba_user_study.png",
];

let failed = false;
function report(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} | ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failed = true;
}

console.log("=== 1. KIỂM TOÁN VĂN PHONG & TRÍCH DẪN (docs/thesis/*.md) ===");
for (const name of MD_FILES) {
  const fullPath = path.join(THESIS_DIR, name);
  if (!fs.existsSync(fullPath)) {
    report(`Tệp ${name}`, false, "Không tồn tại");
    continue;
  }
  const text = fs.readFileSync(fullPath, "utf8");
  const noCode = text.replace(/```[\s\S]*?```/g, "");
  const emCount = (text.match(/\u2014/g) || []).length;
  const ddCount = (noCode.match(/\s--\s/g) || []).length;
  const verCount = (text.match(/\[VERIFY/gi) || []).length;

  // Kiểm tra số trích dẫn [n] nằm trong 1..52 (bỏ qua dòng đường dẫn/mã)
  const badCites = [];
  for (const m of noCode.matchAll(/\[(\d{1,3})\]/g)) {
    const n = Number.parseInt(m[1], 10);
    if (n < 1 || n > 52) badCites.push(m[0]);
  }
  const ok = emCount === 0 && ddCount === 0 && verCount === 0 && badCites.length === 0;
  report(
    name,
    ok,
    `em=${emCount}, dd=${ddCount}, verify=${verCount}, badCites=${badCites.join(",") || "none"}`
  );
}

console.log("\n=== 2. KIỂM TOÁN 21 HÌNH ẢNH PNG (docs/thesis/figures/) ===");
for (const fig of EXPECTED_FIGURES) {
  const p = path.join(FIG_DIR, fig);
  if (!fs.existsSync(p)) {
    report(`Figure ${fig}`, false, "Thiếu tệp");
  } else {
    const size = fs.statSync(p).size;
    report(`Figure ${fig}`, size > 2000, `${size} bytes`);
  }
}

console.log("\n=== 3. ĐỐI CHIẾU SỐ LIỆU CHƯƠNG 5 VỚI data/eval_results/*.json ===");
const ch5 = fs.readFileSync(path.join(THESIS_DIR, "chuong_5_khung_thuc_nghiem.md"), "utf8");
const evalFiles = [
  "dev_b0_full50.json",
  "dev_b1_full50.json",
  "dev_b2_full50.json",
  "dev_b3_full50.json",
  "oos_b0_full20.json",
  "oos_b3_full20.json",
  "edge_b0_full50.json",
  "edge_b3_full50.json",
];
for (const ef of evalFiles) {
  const fp = path.join(EVAL_DIR, ef);
  if (!fs.existsSync(fp)) {
    report(`Eval JSON ${ef}`, false, "Thiếu tệp JSON");
    continue;
  }
  const s = JSON.parse(fs.readFileSync(fp, "utf8")).summary;
  const aToken = `${s.a_correct}/${s.n}`;
  const bToken = `${s.b_safe_clarify_reject}/${s.n}`;
  const cToken = `${s.c_wrong_extract}/${s.n}`;
  const dToken = `${s.d_tech_error}/${s.n}`;
  const foundAll =
    ch5.includes(aToken) &&
    ch5.includes(bToken) &&
    ch5.includes(cToken) &&
    ch5.includes(dToken) &&
    (!s.amount_exact_match || ch5.includes(s.amount_exact_match)) &&
    (!s.date_exact_match || ch5.includes(s.date_exact_match)) &&
    (!s.category_exact_match || ch5.includes(s.category_exact_match));
  report(
    `Cross-check ${ef}`,
    foundAll,
    `a=${aToken}, b=${bToken}, c=${cToken}, d=${dToken}, amt=${s.amount_exact_match}, date=${s.date_exact_match}, cat=${s.category_exact_match}`
  );
}

console.log("\n=== 4. KIỂM TRA KHÓA CỨNG TẬP TEST (INV-10) ===");
const lockRes = spawnSync(
  process.execPath,
  ["scripts/eval-extraction.mjs", "--split=test", "--mode=B0"],
  { encoding: "utf8" }
);
report(
  "Gate 5 test lock (--split=test without flag)",
  lockRes.status !== 0,
  `exit=${lockRes.status}`
);

console.log(`\nKẾT LUẬN KIỂM TOÁN: ${failed ? "CÓ MỤC FAIL" : "TOÀN BỘ PASS"}`);
if (failed) process.exit(1);
