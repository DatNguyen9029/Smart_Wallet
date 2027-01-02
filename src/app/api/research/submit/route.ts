import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { isResearchCollectionEnabled } from "@/lib/env";
import {
  MAX_AUDIO_BYTES,
  validateAudioUpload,
} from "@/lib/rules/audio-validator";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const participantCodeSchema = z.string().regex(/^P-[A-Z0-9]{4}$/);
const difficultySchema = z.enum(["clear", "natural", "hard", "oos"]);

export async function POST(request: Request) {
  if (!isResearchCollectionEnabled()) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Cổng thu thập dữ liệu tạm thời đóng. Vui lòng quay lại sau.",
      retryable: false,
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const pCodeParsed = participantCodeSchema.safeParse(
    String(formData.get("participant_code") ?? "").trim().toUpperCase()
  );
  const sentenceId = String(formData.get("sentence_id") ?? "").trim();
  const diffParsed = difficultySchema.safeParse(
    String(formData.get("difficulty") ?? "clear")
  );
  const audioField = formData.get("audio");

  if (!pCodeParsed.success || !sentenceId || !(audioField instanceof File)) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Thiếu mã người tham gia, mã câu hoặc file ghi âm.",
      retryable: false,
    });
  }

  if (audioField.size === 0) {
    return createErrorResponse({
      code: "AUDIO_EMPTY",
      message: "File ghi âm rỗng. Vui lòng ghi âm lại.",
      retryable: false,
    });
  }
  if (audioField.size > MAX_AUDIO_BYTES) {
    return createErrorResponse({
      code: "AUDIO_TOO_LARGE",
      message: "File ghi âm vượt quá giới hạn 2 MB. Vui lòng nói ngắn gọn 3–7 giây.",
      retryable: false,
    });
  }

  const durationRaw = Number(formData.get("client_duration_ms") ?? 3000);
  const bytes = new Uint8Array(await audioField.arrayBuffer());
  const validation = validateAudioUpload({
    bytes,
    clientDurationMs: Number.isFinite(durationRaw) ? durationRaw : 3000,
  });

  if (!validation.ok) {
    return createErrorResponse({
      code: validation.code,
      message: validation.message,
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    const { data: participant } = await admin
      .schema("research")
      .from("participants")
      .select("participant_code, consent_research_accepted, withdrawn_at")
      .eq("participant_code", pCodeParsed.data)
      .maybeSingle();

    if (!participant || participant.withdrawn_at) {
      return createErrorResponse({
        code: "FORBIDDEN",
        message: "Mã người tham gia không hợp lệ hoặc đã rút dữ liệu.",
        retryable: false,
      });
    }

    const clipCode = `${pCodeParsed.data}-${sentenceId}`;
    let storagePath: string | null = null;

    // Chỉ lưu file vào bucket private `research-audio` nếu có Đồng thuận B (CONSENT_FORM.md §6)
    if (participant.consent_research_accepted) {
      const ext =
        validation.mimeType === "audio/wav"
          ? "wav"
          : validation.mimeType === "audio/mp4"
            ? "m4a"
            : validation.mimeType === "audio/ogg"
              ? "ogg"
              : "webm";
      const path = `${pCodeParsed.data}/${clipCode}.${ext}`;
      const { error: uploadErr } = await admin.storage
        .from("research-audio")
        .upload(path, bytes, {
          contentType: validation.mimeType,
          upsert: true,
        });
      if (uploadErr) {
        return createErrorResponse({
          code: "INTERNAL_ERROR",
          message: "Không thể lưu bản ghi âm. Vui lòng thử lại.",
          retryable: true,
        });
      }
      storagePath = path;
    }

    const { error: insertErr } = await admin
      .schema("research")
      .from("clips")
      .insert({
        clip_code: clipCode,
        participant_code: pCodeParsed.data,
        sentence_id: sentenceId,
        split: "pilot",
        difficulty: diffParsed.success ? diffParsed.data : "clear",
        actual_mime: validation.mimeType,
        duration_ms:
          validation.durationMs ??
          (Number.isFinite(durationRaw) ? Math.round(durationRaw) : 3000),
        size_bytes: validation.sizeBytes,
        storage_path: storagePath,
      });

    if (insertErr && insertErr.code !== "23505") {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể ghi nhận bản ghi âm. Vui lòng thử lại.",
        retryable: true,
      });
    }

    return createSuccessResponse(
      {
        clipCode,
        storedForResearch: Boolean(storagePath),
      },
      201
    );
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
}
