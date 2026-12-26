import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { isResearchCollectionEnabled } from "@/lib/env";
import {
  DEV_PILOT_PROMPT_SET,
  generateParticipantCode,
  generateWithdrawalCode,
  hashWithdrawalCode,
} from "@/lib/research/research-utils";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sessionSchema = z.object({
  age_18_confirmed: z.literal(true),
  consent_service_accepted: z.literal(true),
  consent_research_accepted: z.boolean(),
  accent_region: z
    .enum(["north", "central", "south", "other"])
    .nullable()
    .optional(),
});

export async function POST(request: Request) {
  if (!isResearchCollectionEnabled()) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message:
        "Cổng thu thập nghiên cứu đang tạm khóa chờ GVHD xác nhận đồng thuận (S-03) và điều khoản Vercel Hobby (S-04).",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu không phải JSON hợp lệ.",
      retryable: false,
    });
  }

  const parsed = sessionSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message:
        "Bắt buộc xác nhận đủ 18 tuổi và Đồng thuận A (xử lý dịch vụ AI) trước khi bắt đầu.",
      retryable: false,
    });
  }

  const participantCode = generateParticipantCode();
  const withdrawalCode = generateWithdrawalCode();
  const withdrawalHash = hashWithdrawalCode(withdrawalCode);

  try {
    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .schema("research")
      .from("participants")
      .insert({
        participant_code: participantCode,
        withdrawal_code_hash: withdrawalHash,
        consent_service_accepted: true,
        consent_research_accepted: parsed.data.consent_research_accepted,
        age_18_confirmed: true,
        accent_region: parsed.data.accent_region ?? null,
        split: "pilot",
      });

    if (error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể khởi tạo mã người tham gia nghiên cứu.",
        retryable: true,
      });
    }

    return createSuccessResponse(
      {
        participantCode,
        withdrawalCode, // chỉ trả 1 lần duy nhất!
        consentResearchAccepted: parsed.data.consent_research_accepted,
        prompts: DEV_PILOT_PROMPT_SET,
      },
      201
    );
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình đầy đủ Supabase server cho schema research.",
      retryable: false,
    });
  }
}
