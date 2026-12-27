import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { isFutureVnDate } from "@/lib/rules/date-normalizer";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

const updateTxSchema = z
  .object({
    transaction_type: z.enum(["expense", "income"]),
    amount_vnd: z.number().int().positive().max(1_000_000_000_000),
    category_id: z.string().uuid(),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    date_status: z.enum(["exact", "unknown"]),
    note: z.string().max(300).default(""),
  })
  .superRefine((val, ctx) => {
    if (val.date_status === "exact" && !val.transaction_date) {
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getServerAuthContext();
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
      message: "Vui lòng đăng nhập để sửa giao dịch.",
      retryable: false,
    });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã giao dịch không hợp lệ.",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = updateTxSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message:
        firstIssue?.code === "custom"
          ? firstIssue.message
          : "Dữ liệu cập nhật không hợp lệ. Vui lòng kiểm tra lại.",
      retryable: false,
    });
  }

  const payload = parsed.data;
  if (
    payload.date_status === "exact" &&
    payload.transaction_date &&
    isFutureVnDate(payload.transaction_date)
  ) {
    return createErrorResponse({
      code: "FUTURE_DATE_BLOCKED",
      message: "Không thể đổi sang ngày tương lai.",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const { data: catRow } = await supabase
    .from("categories")
    .select("id, type")
    .eq("id", payload.category_id)
    .maybeSingle();

  if (!catRow || catRow.type !== payload.transaction_type) {
    return createErrorResponse({
      code: "INVALID_CATEGORY",
      message: "Danh mục không hợp lệ hoặc không khớp loại thu/chi.",
      retryable: false,
    });
  }

  const { data, error } = await supabase
    .from("transactions")
    .update({
      transaction_type: payload.transaction_type,
      amount_vnd: payload.amount_vnd,
      category_id: payload.category_id,
      transaction_date:
        payload.date_status === "exact" ? payload.transaction_date : null,
      date_status: payload.date_status,
      note: payload.note.trim(),
    })
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("*")
    .maybeSingle();

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể cập nhật giao dịch.",
      retryable: true,
    });
  }

  if (!data) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không tìm thấy giao dịch cần sửa.",
      retryable: false,
      status: 404,
    });
  }

  return createSuccessResponse({ transaction: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getServerAuthContext();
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
      message: "Vui lòng đăng nhập để xóa giao dịch.",
      retryable: false,
    });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã giao dịch không hợp lệ.",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xóa giao dịch.",
      retryable: true,
    });
  }

  if (!data) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không tìm thấy giao dịch cần xóa.",
      retryable: false,
      status: 404,
    });
  }

  return createSuccessResponse({ deletedId: data.id });
}
