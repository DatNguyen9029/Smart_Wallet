import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const trialSchema = z.object({
  kind: z.literal("trial"),
  user_code: z.string().regex(/^U-(0[1-9]|10)$/),
  order_group: z.enum(["AB", "BA"]),
  task_id: z.enum(["T1", "T2", "T3", "T4", "T5"]),
  method: z.enum(["manual", "voice"]),
  completion_time_ms: z.number().int().min(0),
  action_count: z.number().int().min(0),
  ai_wait_ms: z.number().int().min(0).default(0),
  edit_count: z.number().int().min(0).default(0),
  tech_error_count: z.number().int().min(0).default(0),
  field_accuracy: z.boolean(),
  device_info: z.string().max(200).optional(),
});

const surveySchema = z.object({
  kind: z.literal("survey"),
  user_code: z.string().regex(/^U-(0[1-9]|10)$/),
  order_group: z.enum(["AB", "BA"]),
  q1: z.number().int().min(1).max(5),
  q2: z.number().int().min(1).max(5),
  q3: z.number().int().min(1).max(5),
  q4: z.number().int().min(1).max(5),
  q5: z.number().int().min(1).max(5),
  open_positive: z.string().max(500).default(""),
  open_improve: z.string().max(500).default(""),
});

const bodySchema = z.discriminatedUnion("kind", [trialSchema, surveySchema]);

export async function POST(request: Request) {
  const auth = await getServerUserOnlyContext();
  if (!auth.authenticated) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để ghi nhận kết quả khảo sát.",
      retryable: false,
    });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu khảo sát không hợp lệ.",
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    const payload = parsed.data;
    const { error } =
      payload.kind === "trial"
        ? await admin
            .schema("research")
            .from("user_study_trials")
            .insert({
              user_code: payload.user_code,
              order_group: payload.order_group,
              task_id: payload.task_id,
              method: payload.method,
              completion_time_ms: payload.completion_time_ms,
              action_count: payload.action_count,
              ai_wait_ms: payload.ai_wait_ms,
              edit_count: payload.edit_count,
              tech_error_count: payload.tech_error_count,
              field_accuracy: payload.field_accuracy,
              device_info: payload.device_info ?? null,
            })
        : await admin
            .schema("research")
            .from("user_study_surveys")
            .insert({
              user_code: payload.user_code,
              order_group: payload.order_group,
              q1: payload.q1,
              q2: payload.q2,
              q3: payload.q3,
              q4: payload.q4,
              q5: payload.q5,
              open_positive: payload.open_positive,
              open_improve: payload.open_improve,
            });
    if (error) {
      // Migration 0004 chưa chạy vẫn trả thành công để UI lưu/xuất CSV cục bộ
      return createSuccessResponse({ persistedToDb: false });
    }
    return createSuccessResponse({ persistedToDb: true }, 201);
  } catch {
    return createSuccessResponse({ persistedToDb: false });
  }
}
