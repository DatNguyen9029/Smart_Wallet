import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

export async function GET(request: Request) {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Yêu cầu đăng nhập.",
      retryable: false,
    });
  }
  if (!auth.isAdmin) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Không có quyền quản trị.",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase client.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const errorFilter = url.searchParams.get("error_code");
  const onlyConflicts = url.searchParams.get("only_conflicts") === "true";

  // Chỉ select metadata sạch — KHÔNG chứa audio, transcript hay PII (INV-07)
  let query = supabase
    .from("ai_logs")
    .select(
      "id, request_id, input_mode, stt_model, llm_model, prompt_version, schema_version, lexicon_version, pipeline_status, outcome, reason_code, error_code, eval_group, mapping_conflict, category_source, edited_fields, stt_latency_ms, llm_latency_ms, total_latency_ms, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (statusFilter) {
    query = query.eq("pipeline_status", statusFilter);
  }
  if (errorFilter) {
    query = query.eq("error_code", errorFilter);
  }
  if (onlyConflicts) {
    query = query.eq("mapping_conflict", true);
  }

  const { data, error } = await query;
  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tải nhật ký AI.",
      retryable: true,
    });
  }

  const logs = data ?? [];
  const latencies = logs
    .map((l) => Number(l.total_latency_ms ?? 0))
    .filter((n) => n >= 0)
    .sort((a, b) => a - b);

  const byStatus: Record<string, number> = {};
  const byErrorCode: Record<string, number> = {};
  let conflictCount = 0;
  let failedCount = 0;

  for (const row of logs) {
    const st = String(row.pipeline_status ?? "unknown");
    byStatus[st] = (byStatus[st] ?? 0) + 1;
    if (st === "failed") failedCount += 1;
    if (row.mapping_conflict) conflictCount += 1;
    if (row.error_code) {
      const ec = String(row.error_code);
      byErrorCode[ec] = (byErrorCode[ec] ?? 0) + 1;
    }
  }

  return createSuccessResponse({
    logs,
    stats: {
      total: logs.length,
      failedCount,
      conflictCount,
      p50LatencyMs: percentile(latencies, 50),
      p95LatencyMs: percentile(latencies, 95),
      byStatus,
      byErrorCode,
    },
  });
}
