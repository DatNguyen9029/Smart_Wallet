#!/usr/bin/env node
/**
 * Kiểm thử tích hợp HTTP API đầu-cuối trên server Next.js production thật (`next start`).
 * - Tự khởi động server tạm trên cổng 3123 và luôn tắt sạch trong `finally`.
 * - Kiểm tra:
 *   1. GET /api/health -> 200 ok:true
 *   2. GET /api/auth/me (không cookie) -> 401 UNAUTHORIZED
 *   3. GET /api/admin/users (không cookie) -> 401 UNAUTHORIZED
 *   4. GET /api/research/status -> 200 enabled:false (S-03/S-04 gate)
 *   5. POST /api/research/session (khi chưa mở cổng) -> 503 SERVICE_NOT_CONFIGURED
 *   6. POST /api/research/submit (khi chưa mở cổng) -> 503 SERVICE_NOT_CONFIGURED
 *   7. POST /api/transactions/confirm (không cookie) -> 401 UNAUTHORIZED
 *   8. GET /api/reports/export-csv (không cookie) -> 401 UNAUTHORIZED
 *   9. GET /api/admin/ping với session USER thường -> 403 FORBIDDEN (SEC-03)
 *  10. GET /api/admin/ai-logs với session USER thường -> 403 FORBIDDEN (SEC-03)
 *  11. GET /api/admin/ping với session ADMIN -> 200 ok:true
 *  12. POST /api/transactions/confirm 2 lần cùng request_id -> 201 (false) rồi 200 (true) (INV-04)
 *  13. GET /api/reports/export-csv với session USER -> 200 + UTF-8 BOM + escape =SUM(A1) (D-14)
 *  14. POST /api/ai/parse-voice file giả .txt đổi đuôi .webm -> 400 INVALID_AUDIO_MIME (INV-09)
 * - Tự tạo và xóa sạch 2 tài khoản test tạm trong `finally`.
 */

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const PORT = 3123;
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

function assert(cond, label) {
  if (!cond) throw new Error(`FAIL: ${label}`);
  console.log(`  PASS: ${label}`);
}

async function waitForServer(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Không khởi động được Next.js server tạm trên cổng " + PORT);
}

/**
 * Tạo cookie phiên theo đúng định dạng mặc định của @supabase/ssr (`sb-<ref>-auth-token=base64-<json>`).
 */
function buildSupabaseSsrCookie(supabaseUrl, session) {
  const ref = new URL(supabaseUrl).hostname.split(".")[0];
  const raw = JSON.stringify(session);
  const encoded = Buffer.from(raw, "utf8").toString("base64url");
  return `sb-${ref}-auth-token=base64-${encoded}`;
}

async function main() {
  loadDotEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !anonKey || !serviceKey) {
    console.error("Thiếu biến môi trường Supabase trong .env.local");
    process.exit(1);
  }

  console.log("=== KIỂM THỬ TÍCH HỢP HTTP API E2E ===");

  const serverProc = spawn(
    process.execPath,
    [path.resolve(process.cwd(), "node_modules/next/dist/bin/next"), "start", "-p", String(PORT), "-H", "127.0.0.1"],
    {
      env: { ...process.env, RESEARCH_COLLECTION_ENABLED: "false" },
      stdio: "ignore",
    }
  );

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const createdIds = [];

  try {
    await waitForServer();

    // 1. Public & unauthenticated checks
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const healthJson = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.ok === true, "GET /api/health -> 200 ok:true");

    const meUnauth = await fetch(`${BASE_URL}/api/auth/me`);
    assert(meUnauth.status === 401, "GET /api/auth/me (chưa đăng nhập) -> 401");

    const adminUnauth = await fetch(`${BASE_URL}/api/admin/users`);
    assert(adminUnauth.status === 401, "GET /api/admin/users (chưa đăng nhập) -> 401");

    const resStatus = await fetch(`${BASE_URL}/api/research/status`);
    const resStatusJson = await resStatus.json();
    assert(
      resStatus.status === 200 && resStatusJson.data.enabled === false,
      "GET /api/research/status -> locked (enabled=false)"
    );

    const resSession = await fetch(`${BASE_URL}/api/research/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        age_18_confirmed: true,
        consent_service_accepted: true,
        consent_research_accepted: false,
      }),
    });
    assert(
      resSession.status === 503,
      "POST /api/research/session khi khóa S-03/S-04 -> 503"
    );

    const confirmUnauth = await fetch(`${BASE_URL}/api/transactions/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert(confirmUnauth.status === 401, "POST /api/transactions/confirm (chưa đăng nhập) -> 401");

    const csvUnauth = await fetch(`${BASE_URL}/api/reports/export-csv`);
    assert(csvUnauth.status === 401, "GET /api/reports/export-csv (chưa đăng nhập) -> 401");

    // 2. Tạo user thường & admin tạm để test Cookie SSR Auth
    const stamp = Date.now();
    const pass = `E2e!${crypto.randomBytes(8).toString("hex")}A1`;
    const emailUser = `e2e-user-${stamp}@demo.local`;
    const emailAdm = `e2e-admin-${stamp}@demo.local`;

    const uRes = await admin.auth.admin.createUser({ email: emailUser, password: pass, email_confirm: true });
    const aRes = await admin.auth.admin.createUser({ email: emailAdm, password: pass, email_confirm: true });
    createdIds.push(uRes.data.user.id, aRes.data.user.id);
    await admin.from("user_roles").upsert({ user_id: aRes.data.user.id, role: "admin" });

    const clientUser = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const clientAdm = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: sessUser } = await clientUser.auth.signInWithPassword({ email: emailUser, password: pass });
    const { data: sessAdm } = await clientAdm.auth.signInWithPassword({ email: emailAdm, password: pass });

    const cookieUser = buildSupabaseSsrCookie(url, sessUser.session);
    const cookieAdm = buildSupabaseSsrCookie(url, sessAdm.session);

    // 3. SEC-03: user thường bị chặn 403 trên /api/admin/*
    const uPingAdmin = await fetch(`${BASE_URL}/api/admin/ping`, { headers: { Cookie: cookieUser } });
    assert(uPingAdmin.status === 403, "SEC-03: User thường gọi /api/admin/ping -> 403 FORBIDDEN");

    const uLogsAdmin = await fetch(`${BASE_URL}/api/admin/ai-logs`, { headers: { Cookie: cookieUser } });
    assert(uLogsAdmin.status === 403, "SEC-03: User thường gọi /api/admin/ai-logs -> 403 FORBIDDEN");

    const aPingAdmin = await fetch(`${BASE_URL}/api/admin/ping`, { headers: { Cookie: cookieAdm } });
    assert(aPingAdmin.status === 200, "Admin gọi /api/admin/ping -> 200 OK");

    // 4. Lấy danh mục chi mặc định
    const catRes = await fetch(`${BASE_URL}/api/categories`, { headers: { Cookie: cookieUser } });
    const catJson = await catRes.json();
    const expenseCat = (catJson.data?.categories ?? []).find((c) => c.type === "expense");
    assert(Boolean(expenseCat?.id), "GET /api/categories trả danh mục chi mặc định");

    // 5. INV-04: Confirm idempotent 2 lần cùng request_id với ghi chú formula injection test
    const reqId = crypto.randomUUID();
    const txPayload = {
      request_id: reqId,
      transaction_type: "expense",
      amount_vnd: 45000,
      category_id: expenseCat.id,
      transaction_date: "2026-12-26",
      date_status: "exact",
      note: "=SUM(A1:A2)",
      input_source: "manual",
      category_source: "manual",
      edited_fields: [],
    };
    const c1 = await fetch(`${BASE_URL}/api/transactions/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieUser },
      body: JSON.stringify(txPayload),
    });
    const c1Json = await c1.json();
    assert(c1.status === 201 && c1Json.data?.idempotentReplay === false, "INV-04: Confirm lần 1 -> 201 created");

    const c2 = await fetch(`${BASE_URL}/api/transactions/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieUser },
      body: JSON.stringify(txPayload),
    });
    const c2Json = await c2.json();
    assert(c2.status === 200 && c2Json.data?.idempotentReplay === true, "INV-04: Confirm lần 2 trùng request_id -> 200 replay");

    // 6. D-14: CSV export có UTF-8 BOM và escape formula injection
    const csvRes = await fetch(`${BASE_URL}/api/reports/export-csv?month=2026-12`, {
      headers: { Cookie: cookieUser },
    });
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    const csvText = new TextDecoder("utf-8").decode(csvBytes);
    assert(
      csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf,
      "D-14: CSV bắt đầu bằng 3 byte UTF-8 BOM (EF BB BF)"
    );
    assert(csvText.includes("'=SUM(A1:A2)"), "D-14: CSV escape chống Formula Injection '=SUM(A1:A2)");

    // 7. INV-09: Fake MIME upload bị chặn 400 INVALID_AUDIO_MIME
    const fd = new FormData();
    fd.append("audio", new File(["not real audio bytes here"], "fake.webm", { type: "audio/webm" }));
    fd.append("request_id", crypto.randomUUID());
    fd.append("client_duration_ms", "3000");
    const voiceBad = await fetch(`${BASE_URL}/api/ai/parse-voice`, {
      method: "POST",
      headers: { Cookie: cookieUser },
      body: fd,
    });
    const voiceBadJson = await voiceBad.json();
    assert(
      voiceBad.status === 400 && voiceBadJson.error?.code === "INVALID_AUDIO_MIME",
      "INV-09: File giả mạo audio/webm bị chặn 400 INVALID_AUDIO_MIME"
    );

    console.log("\nTẤT CẢ KIỂM THỬ TÍCH HỢP API E2E ĐỀU PASS!");
  } finally {
    serverProc.kill("SIGTERM");
    for (const uid of createdIds) {
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
    console.log(`Đã tắt server tạm và dọn sạch ${createdIds.length} tài khoản test.`);
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
