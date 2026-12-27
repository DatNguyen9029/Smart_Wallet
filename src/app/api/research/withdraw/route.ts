import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  hashWithdrawalCode,
  normalizeWithdrawalCode,
} from "@/lib/research/research-utils";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const withdrawSchema = z.object({
  withdrawal_code: z.string().min(8).max(32),
});

/**
 * Tra cứu trạng thái yêu cầu rút dữ liệu bằng Mã rút lui (luôn hoạt động kể cả khi đóng thu thập).
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("code") ?? "";
  const code = normalizeWithdrawalCode(raw);
  if (!code) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã rút lui không đúng định dạng (ví dụ: W-ABCD-1234).",
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    const hash = hashWithdrawalCode(code);
    const { data, error } = await admin
      .schema("research")
      .from("withdrawal_requests")
      .select("status, requested_at, completed_at")
      .eq("withdrawal_code_hash", hash)
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tra cứu trạng thái rút dữ liệu.",
        retryable: true,
      });
    }

    return createSuccessResponse({
      found: Boolean(data),
      status: data?.status ?? null,
      requestedAt: data?.requested_at ?? null,
      completedAt: data?.completed_at ?? null,
    });
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
}

/**
 * Yêu cầu rút và xóa dữ liệu theo Mã rút lui (D-15).
 * Xóa audio trong bucket private `research-audio`, đánh dấu `deleted_at` và `withdrawn_at`.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = withdrawSchema.safeParse(body);
  const code = parsed.success
    ? normalizeWithdrawalCode(parsed.data.withdrawal_code)
    : null;

  if (!code) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã rút lui không đúng định dạng (ví dụ: W-ABCD-1234).",
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    const hash = hashWithdrawalCode(code);

    const { data: participant } = await admin
      .schema("research")
      .from("participants")
      .select("participant_code, withdrawn_at")
      .eq("withdrawal_code_hash", hash)
      .maybeSingle();

    if (!participant) {
      await admin.schema("research").from("withdrawal_requests").insert({
        withdrawal_code_hash: hash,
        status: "not_found",
      });
      return createSuccessResponse({
        status: "not_found",
        message: "Không tìm thấy hồ sơ nghiên cứu khớp với Mã rút lui này.",
      });
    }

    // Lấy danh sách file audio cần xóa
    const { data: clips } = await admin
      .schema("research")
      .from("clips")
      .select("id, storage_path")
      .eq("participant_code", participant.participant_code);

    const paths = (clips ?? [])
      .map((c) => c.storage_path)
      .filter((p): p is string => typeof p === "string" && p.length > 0);

    if (paths.length > 0) {
      await admin.storage.from("research-audio").remove(paths);
    }

    const nowIso = new Date().toISOString();
    await admin
      .schema("research")
      .from("clips")
      .update({ storage_path: null, gold_transcript: null, gold_label: null, deleted_at: nowIso })
      .eq("participant_code", participant.participant_code);

    await admin
      .schema("research")
      .from("participants")
      .update({ withdrawn_at: nowIso })
      .eq("participant_code", participant.participant_code);

    await admin.schema("research").from("withdrawal_requests").insert({
      withdrawal_code_hash: hash,
      status: "completed",
      completed_at: nowIso,
    });

    return createSuccessResponse({
      status: "completed",
      deletedClipsCount: paths.length,
      message:
        "Đã tiếp nhận và xóa toàn bộ audio/nhãn gắn với Mã rút lui khỏi hệ thống nghiên cứu.",
    });
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
}
