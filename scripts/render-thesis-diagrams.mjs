#!/usr/bin/env node
/**
 * Kết xuất tự động 10 sơ đồ chuẩn UML/KTPM thành ảnh PNG độ nét cao trong docs/thesis/figures/
 * qua dịch vụ Kroki (PlantUML + Mermaid).
 * - Đọc 2 tệp PlantUML: docs/thesis/diagrams/uc_overview.puml, uc_ai_flow.puml
 * - Trích 8 khối Mermaid theo thứ tự từ docs/thesis/dac_ta_use_case.md
 */

import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve(process.cwd(), "docs/thesis/figures");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function renderViaKroki(engine, source, outFile) {
  const url = `https://kroki.io/${engine}/png`;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain; charset=utf-8" },
        body: source,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 300)}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 2000) {
        throw new Error(`PNG quá nhỏ (${buf.length} bytes), nghi lỗi render.`);
      }
      fs.writeFileSync(path.join(OUT_DIR, outFile), buf);
      console.log(`PASS | ${engine} -> ${outFile} (${buf.length} bytes)`);
      return;
    } catch (err) {
      lastErr = err;
      console.warn(`RETRY ${attempt}/3 | ${outFile}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw new Error(`Không thể render ${outFile}: ${lastErr?.message || lastErr}`);
}

function polishMermaidForExport(source) {
  let clean = source;
  if (/^\s*sequenceDiagram/m.test(clean)) {
    // Mermaid sequenceDiagram in trực tiếp dấu ngoặc kép ở alias nếu bao bằng "..."
    clean = clean.replace(
      /^(\s*(?:actor|participant)\s+\w+\s+as\s+)"([^"]+)"$/gm,
      "$1$2"
    );
  }
  const initDirective =
    "%%{init: {'theme':'base','themeVariables':{'primaryColor':'#F0FDFA','primaryTextColor':'#0F172A','primaryBorderColor':'#0F766E','lineColor':'#334155','secondaryColor':'#F8FAFC','tertiaryColor':'#FFFFFF','noteBkgColor':'#FEF9C3','noteBorderColor':'#CA8A04','edgeLabelBackground':'#FFFFFF','fontFamily':'Arial'}}}%%\n";
  return initDirective + clean;
}

function extractMermaidBlocks(mdPath) {
  const text = fs.readFileSync(mdPath, "utf8");
  const blocks = [];
  const regex = /```mermaid\s*\r?\n([\s\S]*?)```/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    blocks.push(polishMermaidForExport(m[1].trim()));
  }
  return blocks;
}

async function main() {
  // 1. PlantUML (Hình 3.2 & Hình 3.3)
  const pumlJobs = [
    ["docs/thesis/diagrams/uc_overview.puml", "hinh_3_2_uc_overview.png"],
    ["docs/thesis/diagrams/uc_ai_flow.puml", "hinh_3_3_uc_ai_flow.png"],
  ];
  for (const [srcPath, outFile] of pumlJobs) {
    const src = fs.readFileSync(path.resolve(process.cwd(), srcPath), "utf8");
    await renderViaKroki("plantuml", src, outFile);
  }

  // 2. 8 khối Mermaid theo đúng thứ tự mục 5.1 .. 5.8 trong dac_ta_use_case.md
  const blocks = extractMermaidBlocks(
    path.resolve(process.cwd(), "docs/thesis/dac_ta_use_case.md")
  );
  const expectedMermaidFiles = [
    "hinh_3_1_architecture.png",
    "hinh_3_4_activity_ai.png",
    "hinh_3_5_sequence_confirm.png",
    "hinh_3_6_state_draft.png",
    "hinh_3_7_class_adapter.png",
    "hinh_3_8_erd_schemas.png",
    "hinh_4_1_wav_pipeline.png",
    "hinh_5_1_eval_protocol.png",
  ];
  if (blocks.length !== expectedMermaidFiles.length) {
    throw new Error(
      `Số khối Mermaid (${blocks.length}) không khớp danh sách mong đợi (${expectedMermaidFiles.length}).`
    );
  }
  for (let i = 0; i < blocks.length; i += 1) {
    await renderViaKroki("mermaid", blocks[i], expectedMermaidFiles[i]);
  }
  console.log(`\nHoàn tất kết xuất ${pumlJobs.length + expectedMermaidFiles.length} hình PNG vào docs/thesis/figures/.`);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
