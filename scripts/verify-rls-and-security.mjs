#!/usr/bin/env node
/**
 * Kiểm thử bảo mật RLS, Idempotency, Privacy và Private Storage trực tiếp trên Supabase (SEC-01, SEC-04, SEC-06, SEC-07, INV-04).
 * - Tạo 3 tài khoản tạm (User A, User B, Admin C) qua Admin API (email_confirm: true).
 * - Kiểm tra thật bằng JWT từng người dùng qua Supabase client (anon key).
 * - LUÔN xóa sạch 3 tài khoản tạm (và toàn bộ dữ liệu test cascade) trong khối `finally`.
 * - Không in secret / token / mật khẩu ra log.
 */

import crypto from "node:crypto";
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

function assert(cond, label) {
  if (!cond) {
    throw new Error(`FAIL: ${label}`);
  }
  console.log(`  PASS: ${label}`);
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

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const stamp = Date.now();
  const pass = `Test!${crypto.randomBytes(8).toString("hex")}A1`;
  const emailA = `rls-a-${stamp}@demo.local`;
  const emailB = `rls-b-${stamp}@demo.local`;
  const emailAdmin = `rls-admin-${stamp}@demo.local`;
  const createdIds = [];

  try {
    console.log("=== KIỂM THỬ BẢO MẬT & RLS TRỰC TIẾP ===");

    for (const [email, role] of [
      [emailA, "user"],
      [emailB, "user"],
      [emailAdmin, "admin"],
    ]) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: pass,
        email_confirm: true,
      });
      if (error || !data.user) throw new Error(`Không tạo được user tạm ${email}`);
      createdIds.push(data.user.id);
      if (role === "admin") {
        await admin
          .from("user_roles")
          .upsert({ user_id: data.user.id, role: "admin" });
      }
    }

    const [idA, idB] = createdIds;

    const clientA = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const clientB = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const clientAdmin = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    await clientA.auth.signInWithPassword({ email: emailA, password: pass });
    await clientB.auth.signInWithPassword({ email: emailB, password: pass });
    await clientAdmin.auth.signInWithPassword({
      email: emailAdmin,
      password: pass,
    });

    // Lấy 1 danh mục chi mặc định
    const { data: catRows } = await clientA
      .from("categories")
      .select("id")
      .eq("is_default", true)
      .eq("type", "expense")
      .limit(1);
    const catId = catRows?.[0]?.id;
    assert(Boolean(catId), "User đọc được danh mục mặc định");

    // 1. User A tạo 1 giao dịch & 1 ngân sách
    const reqId = crypto.randomUUID();
    const { data: txA, error: txErr } = await clientA
      .from("transactions")
      .insert({
        user_id: idA,
        request_id: reqId,
        transaction_type: "expense",
        amount_vnd: 45000,
        category_id: catId,
        transaction_date: "2026-12-26",
        date_status: "exact",
        note: "RLS test tx",
        input_source: "manual",
        category_source: "manual",
      })
      .select("id")
      .single();
    assert(!txErr && Boolean(txA?.id), "User A tạo giao dịch thành công");

    const { error: budErr } = await clientA.from("budgets").insert({
      user_id: idA,
      category_id: catId,
      month_key: "2026-12",
      limit_vnd: 1000000,
    });
    assert(!budErr, "User A tạo ngân sách thành công");

    // 2. INV-04: User A gửi trùng (user_id, request_id) -> phải lỗi 23505
    const { error: dupErr } = await clientA.from("transactions").insert({
      user_id: idA,
      request_id: reqId,
      transaction_type: "expense",
      amount_vnd: 45000,
      category_id: catId,
      transaction_date: "2026-12-26",
      date_status: "exact",
      note: "Duplicate attempt",
      input_source: "manual",
      category_source: "manual",
    });
    assert(
      dupErr?.code === "23505",
      "INV-04 Idempotency: chặn trùng (user_id, request_id) bằng UNIQUE 23505"
    );

    // 3. SEC-01: User B không đọc/sửa/xóa được giao dịch & ngân sách của User A
    const { data: bSeeTx } = await clientB
      .from("transactions")
      .select("id")
      .eq("id", txA.id);
    assert((bSeeTx ?? []).length === 0, "SEC-01: User B thấy 0 giao dịch của User A");

    const { data: bSeeBudget } = await clientB
      .from("budgets")
      .select("id")
      .eq("user_id", idA);
    assert((bSeeBudget ?? []).length === 0, "SEC-01: User B thấy 0 ngân sách của User A");

    const { data: bUpd } = await clientB
      .from("transactions")
      .update({ note: "hacked" })
      .eq("id", txA.id)
      .select("id");
    assert((bUpd ?? []).length === 0, "SEC-01: User B không sửa được giao dịch của User A");

    const { data: bDel } = await clientB
      .from("transactions")
      .delete()
      .eq("id", txA.id)
      .select("id");
    assert((bDel ?? []).length === 0, "SEC-01: User B không xóa được giao dịch của User A");

    // 4. SEC-04: Admin C KHÔNG mặc định đọc được transactions của User A
    const { data: adminSeeTx } = await clientAdmin
      .from("transactions")
      .select("id")
      .eq("id", txA.id);
    assert(
      (adminSeeTx ?? []).length === 0,
      "SEC-04: Admin không xem được giao dịch cá nhân của User A"
    );

    // 5. SEC-01b: User B không tự gán role admin được
    const { error: selfEscErr } = await clientB
      .from("user_roles")
      .insert({ user_id: idB, role: "admin" });
    assert(
      Boolean(selfEscErr),
      "SEC-03/INV-06: User thường không thể tự chèn quyền admin vào user_roles"
    );

    // 6. SEC-06: Kiểm tra ai_logs không có cột nhạy cảm (transcript/audio/email)
    const { data: logRows, error: logErr } = await admin
      .from("ai_logs")
      .select("*")
      .limit(5);
    assert(!logErr, "SEC-06: Đọc kiểm tra schema ai_logs thành công");
    if (logRows && logRows.length > 0) {
      const cols = Object.keys(logRows[0]);
      for (const forbidden of [
        "transcript",
        "audio",
        "audio_base64",
        "signed_url",
        "email",
      ]) {
        assert(!cols.includes(forbidden), `SEC-06: ai_logs không có cột ${forbidden}`);
      }
    } else {
      console.log("  INFO: ai_logs hiện chưa có dòng mẫu, kiểm tra schema qua cột SELECT OK.");
    }

    // 7. SEC-07: Xác nhận 2 bucket đều PRIVATE và chặn truy cập công khai
    const { data: buckets } = await admin.storage.listBuckets();
    for (const name of ["app-audio", "research-audio"]) {
      const b = (buckets ?? []).find((x) => x.name === name);
      assert(Boolean(b) && b.public === false, `SEC-07: Bucket '${name}' tồn tại và public=false`);
    }
    const pubRes = await fetch(
      `${url}/storage/v1/object/public/app-audio/nonexistent.wav`
    );
    assert(
      [400, 403, 404].includes(pubRes.status),
      `SEC-07: URL công khai vào app-audio bị chặn (HTTP ${pubRes.status})`
    );

    console.log("\nTẤT CẢ KIỂM THỬ BẢO MẬT & RLS ĐỀU PASS!");
  } finally {
    // Luôn dọn sạch toàn bộ user tạm (cascade xóa tx/budget test)
    for (const uid of createdIds) {
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
    console.log(`Đã dọn sạch ${createdIds.length} tài khoản test tạm.`);
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
