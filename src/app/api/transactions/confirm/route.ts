import { after } from "next/server";
import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { isFutureVnDate } from "@/lib/rules/date-normalizer";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EDITED_FIELDS = [
  "transaction_type",
  "amount_vnd",
  "category_id",
  "transaction_date",
  "date_status",
  "note",
] as const;

const confirmSchema = z
  .object({
    request_id: z.string().uuid(),
    transaction_type: z.enum(["expense", "income"]),
    amount_vnd: z.number().int().positive().max(1_000_000_000_000),
    category_id: z.string().uuid(),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    date_status: z.enum(["exact", "unknown"]),
    note: z.string().max(300).default(""),
    input_source: z.enum(["voice_ai", "text_ai", "manual"]).default("voice_ai"),
    category_source: z
      .enum([
        "merchant_mapping",
        "keyword_mapping",
        "llm_suggestion",
        "fallback_other",
        "user_override",
        "manual",
      ])
      .default("user_override"),
    edited_fields: z.array(z.enum(ALLOWED_EDITED_FIELDS)).default([]),
  })
  .superRefine((val, ctx) => {
    if (val.date_status === "exact" && val.transaction_date === null) {
      ctx.addIssue({
        code: "custom",
        path: ["transaction_date"],
        message: "Vui lòng chọn ngày cụ thể cho giao dịch.",
      });
    }
    if (val.date_status === "unknown" && val.transaction_date !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["transaction_date"],
        message: "Vui lòng để trống ngày khi chưa xác định ngày giao dịch.",
      });
    }
  });

export async function POST(request: Request) {
  const [auth, bodyOutcome] = await Promise.all([
    getServerUserOnlyContext(),
    request
      .json()
      .then((b) => ({ ok: true as const, body: b }))
      .catch(() => ({ ok: false as const, body: null })),
  ]);
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để xác nhận lưu giao dịch.",
      retryable: false,
    });
  }

  if (!bodyOutcome.ok) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = confirmSchema.safeParse(bodyOutcome.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message:
        firstIssue?.code === "custom"
          ? firstIssue.message
          : "Dữ liệu giao dịch xác nhận không hợp lệ. Vui lòng kiểm tra lại.",
      retryable: false,
    });
  }

  const payload = parsed.data;

  // Chặn ngày tương lai phía server (INV-03)
  if (
    payload.date_status === "exact" &&
    payload.transaction_date &&
    isFutureVnDate(payload.transaction_date)
  ) {
    return createErrorResponse({
      code: "FUTURE_DATE_BLOCKED",
      message: "Không được phép lưu giao dịch ở ngày tương lai.",
      retryable: false,
      requestId: payload.request_id,
    });
  }

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
      requestId: payload.request_id,
    });
  }

  // Kiểm tra whitelist category_id khớp transaction_type
  const { data: categoryRow, error: catError } = await supabase
    .from("categories")
    .select("id, type")
    .eq("id", payload.category_id)
    .maybeSingle();

  if (catError || !categoryRow || categoryRow.type !== payload.transaction_type) {
    return createErrorResponse({
      code: "INVALID_CATEGORY",
      message: "Danh mục không hợp lệ hoặc không khớp loại thu/chi.",
      retryable: false,
      requestId: payload.request_id,
    });
  }

  // Insert idempotent theo UNIQUE (user_id, request_id) — INV-04
  const { data: inserted, error: insertError } = await supabase
    .from("transactions")
    .insert({
      user_id: auth.userId,
      request_id: payload.request_id,
      transaction_type: payload.transaction_type,
      amount_vnd: payload.amount_vnd,
      category_id: payload.category_id,
      transaction_date:
        payload.date_status === "exact" ? payload.transaction_date : null,
      date_status: payload.date_status,
      note: payload.note.trim(),
      input_source: payload.input_source,
      category_source: payload.category_source,
    })
    .select("*")
    .single();

  if (insertError) {
    // 23505: UNIQUE constraint violation -> trả bản ghi đã tồn tại (idempotent replay)
    if (insertError.code === "23505") {
      const { data: existing, error: fetchError } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", auth.userId)
        .eq("request_id", payload.request_id)
        .single();

      if (!fetchError && existing) {
        return createSuccessResponse(
          { transaction: existing, idempotentReplay: true },
          200
        );
      }
    }

    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể lưu giao dịch. Vui lòng thử lại.",
      retryable: true,
      requestId: payload.request_id,
    });
  }

  // Cập nhật ai_logs sạch metadata qua after() để trả phản hồi ngay (fallback await ngoài request scope)
  if (payload.input_source !== "manual") {
    const userId = auth.userId;
    const logUpdateTask = Promise.resolve(
      supabase
        .from("ai_logs")
        .update({
          pipeline_status: "confirmed",
          edited_fields: Array.from(new Set(payload.edited_fields)),
          category_source: payload.category_source,
        })
        .eq("user_id", userId)
        .eq("request_id", payload.request_id)
    ).catch(() => {});
    try {
      after(() => logUpdateTask);
    } catch {
      await logUpdateTask;
    }
  }

  return createSuccessResponse(
    { transaction: inserted, idempotentReplay: false },
    201
  );
}
