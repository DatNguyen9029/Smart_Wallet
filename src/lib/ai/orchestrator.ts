import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { getCloudflareEnv } from "@/lib/env";
import type {
  CategoryMappingRule,
  ConflictCandidate,
  WhitelistCategory,
} from "@/lib/rules/category-mapper";
import { LEXICON_VERSION } from "@/lib/rules/money-normalizer";
import {
  applyDeterministicRules,
  type DraftPipelineStatus,
  type ExtractionOutcome,
  type ExtractionReasonCode,
  type RawTranscriptDraftAlternative,
  type TransactionDraft,
} from "@/lib/rules/pipeline-rules";
import { CloudflareExtractionProvider } from "./cloudflare-extraction";
import { CloudflareSTTProvider } from "./cloudflare-stt";
import {
  PROMPT_VERSION,
  ProviderQuotaError,
  ProviderUpstreamError,
  SCHEMA_VERSION,
  SchemaValidationError,
} from "./types";

export interface ParsePipelineResponse {
  requestId: string;
  inputMode: "voice" | "text";
  status: DraftPipelineStatus;
  outcome: ExtractionOutcome;
  reasonCode: ExtractionReasonCode;
  transcript: string;
  suggestedTranscript: string | null;
  rawAlternative: RawTranscriptDraftAlternative | null;
  suggestedAlternative?: RawTranscriptDraftAlternative | null;
  draft: TransactionDraft;
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
  meta: {
    sttLatencyMs: number | null;
    llmLatencyMs: number;
    totalLatencyMs: number;
    promptVersion: string;
    schemaVersion: string;
    lexiconVersion: string;
  };
}

interface LogEntryInput {
  supabase: SupabaseClient;
  userId: string;
  requestId: string;
  inputMode: "voice" | "text";
  sttProvider: string | null;
  sttModel: string | null;
  llmProvider: string | null;
  llmModel: string | null;
  pipelineStatus:
    | "ready_for_review"
    | "needs_clarification"
    | "rejected"
    | "failed";
  outcome: ExtractionOutcome | null;
  reasonCode: string | null;
  errorCode: string | null;
  evalGroup:
    | "a_correct"
    | "b_safe_clarify_reject"
    | "c_wrong_extract"
    | "d_tech_error"
    | null;
  mappingConflict: boolean;
  categorySource: string | null;
  sttLatencyMs: number | null;
  llmLatencyMs: number | null;
  totalLatencyMs: number;
  usageMeta: Record<string, unknown> | null;
}

/**
 * Ghi nhật ký metadata vào `public.ai_logs` (INV-07).
 * TUYỆT ĐỐI KHÔNG truyền audio, transcript, suggested_transcript, email, PII, token hoặc signed URL.
 */
async function writeCleanAiLog(entry: LogEntryInput): Promise<void> {
  await entry.supabase.from("ai_logs").insert({
    user_id: entry.userId,
    request_id: entry.requestId,
    input_mode: entry.inputMode,
    stt_provider: entry.sttProvider,
    stt_model: entry.sttModel,
    llm_provider: entry.llmProvider,
    llm_model: entry.llmModel,
    prompt_version: PROMPT_VERSION,
    schema_version: SCHEMA_VERSION,
    lexicon_version: LEXICON_VERSION,
    pipeline_status: entry.pipelineStatus,
    outcome: entry.outcome,
    reason_code: entry.reasonCode,
    error_code: entry.errorCode,
    eval_group: entry.evalGroup,
    mapping_conflict: entry.mappingConflict,
    category_source: entry.categorySource,
    edited_fields: [],
    stt_latency_ms: entry.sttLatencyMs,
    llm_latency_ms: entry.llmLatencyMs,
    total_latency_ms: entry.totalLatencyMs,
    usage_meta: entry.usageMeta,
  });
}

/**
 * Đẩy việc ghi `ai_logs` ra sau khi trả HTTP response qua `after()` của Next.js
 * để không cộng thêm ~100-180ms độ trễ DB vào thời gian chờ của người dùng,
 * đồng thời tự fallback sang `await` đồng bộ khi chạy ngoài request scope (Vitest).
 */
async function dispatchCleanAiLog(entry: LogEntryInput): Promise<void> {
  const logTask = writeCleanAiLog(entry).catch(() => {});
  try {
    after(() => logTask);
  } catch {
    await logTask;
  }
}

export async function loadUserCatalog(supabase: SupabaseClient): Promise<{
  categories: WhitelistCategory[];
  mappings: CategoryMappingRule[];
}> {
  const [catRes, mapRes] = await Promise.all([
    supabase.from("categories").select("id, name, type"),
    supabase
      .from("category_mappings")
      .select("id, match_type, pattern, category_id"),
  ]);

  if (catRes.error) {
    throw new Error("Không tải được danh mục giao dịch từ cơ sở dữ liệu.");
  }
  if (mapRes.error) {
    throw new Error("Không tải được quy tắc phân loại từ cơ sở dữ liệu.");
  }

  const categories: WhitelistCategory[] = (catRes.data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    type: row.type === "income" ? "income" : "expense",
  }));

  const mappings: CategoryMappingRule[] = (mapRes.data ?? []).map((row) => ({
    id: String(row.id),
    matchType: row.match_type === "merchant" ? "merchant" : "keyword",
    pattern: String(row.pattern),
    categoryId: String(row.category_id),
  }));

  return { categories, mappings };
}

export class EmptyTranscriptError extends Error {
  readonly code = "STT_EMPTY_TRANSCRIPT" as const;
  constructor() {
    super(
      "Không nhận diện được lời nói rõ ràng. Vui lòng ghi âm nơi ít ồn hoặc nhập câu chữ."
    );
    this.name = "EmptyTranscriptError";
  }
}

export class AiNotConfiguredError extends Error {
  readonly code = "SERVICE_NOT_CONFIGURED" as const;
  constructor() {
    super("Chưa cấu hình khóa Cloudflare Workers AI trên server.");
    this.name = "AiNotConfiguredError";
  }
}

async function runExtractionStage(params: {
  supabase: SupabaseClient;
  userId: string;
  requestId: string;
  inputMode: "voice" | "text";
  transcript: string;
  capturedAt: string;
  sttProvider: string | null;
  sttModel: string | null;
  sttLatencyMs: number | null;
  totalStart: number;
  cfAccountId: string;
  cfApiToken: string;
  cfLlmModel: string | null;
  audioMeta?: { audio_mime: string; audio_bytes: number } | null;
  preloadedCatalogPromise?: Promise<{
    categories: WhitelistCategory[];
    mappings: CategoryMappingRule[];
  } | null>;
}): Promise<ParsePipelineResponse> {
  const preloaded = params.preloadedCatalogPromise
    ? await params.preloadedCatalogPromise
    : null;
  const { categories, mappings } =
    preloaded ?? (await loadUserCatalog(params.supabase));
  const extractor = new CloudflareExtractionProvider({
    accountId: params.cfAccountId,
    apiToken: params.cfApiToken,
    modelId: params.cfLlmModel,
  });

  let extraction;
  try {
    extraction = await extractor.extract({
      transcript: params.transcript,
      allowedCategories: categories,
      promptVersion: PROMPT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      requestId: params.requestId,
    });
  } catch (error) {
    const errorCode =
      error instanceof ProviderQuotaError
        ? error.code
        : error instanceof SchemaValidationError
          ? error.code
          : "INTERNAL_ERROR";

    await dispatchCleanAiLog({
      supabase: params.supabase,
      userId: params.userId,
      requestId: params.requestId,
      inputMode: params.inputMode,
      sttProvider: params.sttProvider,
      sttModel: params.sttModel,
      llmProvider: extractor.name,
      llmModel: params.cfLlmModel,
      pipelineStatus: "failed",
      outcome: null,
      reasonCode: null,
      errorCode,
      evalGroup: "d_tech_error",
      mappingConflict: false,
      categorySource: null,
      sttLatencyMs: params.sttLatencyMs,
      llmLatencyMs: null,
      totalLatencyMs: Date.now() - params.totalStart,
      usageMeta: {
        ...(params.audioMeta ?? {}),
        ...(error instanceof SchemaValidationError
          ? { retry_count: error.retryCount }
          : {}),
      },
    });

    throw error;
  }

  const evaluation = applyDeterministicRules({
    raw: extraction.raw,
    transcript: params.transcript,
    capturedAt: params.capturedAt,
    allowedCategories: categories,
    mappings,
  });

  const totalLatencyMs = Date.now() - params.totalStart;

  await dispatchCleanAiLog({
    supabase: params.supabase,
    userId: params.userId,
    requestId: params.requestId,
    inputMode: params.inputMode,
    sttProvider: params.sttProvider,
    sttModel: params.sttModel,
    llmProvider: extraction.provider,
    llmModel: extraction.modelId,
    pipelineStatus: evaluation.pipelineStatus,
    outcome: evaluation.outcome,
    reasonCode: evaluation.reasonCode,
    errorCode: null,
    evalGroup: null, // eval_group chỉ gán khi chấm nhãn vàng (Gate 5) hoặc đối chiếu xác nhận
    mappingConflict: evaluation.mappingConflict,
    categorySource: evaluation.draft.categorySource,
    sttLatencyMs: params.sttLatencyMs,
    llmLatencyMs: extraction.latencyMs,
    totalLatencyMs,
    usageMeta: {
      ...(params.audioMeta ?? {}),
      retry_count: extraction.retryCount,
      tokens: extraction.usageTokens ?? null,
      initial_category_source: evaluation.draft.categorySource,
      has_suggestion: Boolean(evaluation.suggestedTranscript),
    },
  });

  return {
    requestId: params.requestId,
    inputMode: params.inputMode,
    status: evaluation.pipelineStatus,
    outcome: evaluation.outcome,
    reasonCode: evaluation.reasonCode,
    transcript: params.transcript,
    suggestedTranscript: evaluation.suggestedTranscript,
    rawAlternative: evaluation.rawAlternative,
    suggestedAlternative: evaluation.suggestedAlternative ?? null,
    draft: evaluation.draft,
    warnings: evaluation.warnings,
    mappingConflict: evaluation.mappingConflict,
    conflictCandidates: evaluation.conflictCandidates,
    clarificationQuestion: evaluation.clarificationQuestion,
    meta: {
      sttLatencyMs: params.sttLatencyMs,
      llmLatencyMs: extraction.latencyMs,
      totalLatencyMs,
      promptVersion: PROMPT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      lexiconVersion: LEXICON_VERSION,
    },
  };
}

export async function runVoicePipeline(params: {
  supabase: SupabaseClient;
  userId: string;
  requestId: string;
  capturedAt: string;
  audioBytes: Uint8Array;
  mimeType: string;
}): Promise<ParsePipelineResponse> {
  const cfEnv = getCloudflareEnv();
  if (!cfEnv) {
    throw new AiNotConfiguredError();
  }

  const totalStart = Date.now();
  const audioMeta = {
    audio_mime: params.mimeType,
    audio_bytes: params.audioBytes.byteLength,
  };
  // Tải danh mục + mapping song song với STT để giảm độ trễ nối tiếp;
  // gắn .catch(() => null) để lỗi STT không tạo unhandled rejection.
  const catalogPromise = loadUserCatalog(params.supabase).catch(() => null);
  const stt = new CloudflareSTTProvider({
    accountId: cfEnv.accountId,
    apiToken: cfEnv.apiToken,
    modelId: cfEnv.sttModel,
  });

  let sttResult;
  try {
    sttResult = await stt.transcribe({
      audioBytes: params.audioBytes,
      mimeType: params.mimeType,
      language: "vi",
      requestId: params.requestId,
    });
  } catch (error) {
    const errorCode =
      error instanceof ProviderQuotaError
        ? error.code
        : error instanceof ProviderUpstreamError
          ? error.code
          : "STT_PROVIDER_ERROR";

    await dispatchCleanAiLog({
      supabase: params.supabase,
      userId: params.userId,
      requestId: params.requestId,
      inputMode: "voice",
      sttProvider: stt.name,
      sttModel: cfEnv.sttModel,
      llmProvider: null,
      llmModel: null,
      pipelineStatus: "failed",
      outcome: null,
      reasonCode: null,
      errorCode,
      evalGroup: "d_tech_error",
      mappingConflict: false,
      categorySource: null,
      sttLatencyMs: Date.now() - totalStart,
      llmLatencyMs: null,
      totalLatencyMs: Date.now() - totalStart,
      usageMeta: audioMeta,
    });

    throw error;
  }

  if (!sttResult.transcript) {
    await dispatchCleanAiLog({
      supabase: params.supabase,
      userId: params.userId,
      requestId: params.requestId,
      inputMode: "voice",
      sttProvider: sttResult.provider,
      sttModel: sttResult.modelId,
      llmProvider: null,
      llmModel: null,
      pipelineStatus: "failed",
      outcome: null,
      reasonCode: "UNINTELLIGIBLE",
      errorCode: "STT_EMPTY_TRANSCRIPT",
      evalGroup: "d_tech_error",
      mappingConflict: false,
      categorySource: null,
      sttLatencyMs: sttResult.latencyMs,
      llmLatencyMs: null,
      totalLatencyMs: Date.now() - totalStart,
      usageMeta: audioMeta,
    });

    throw new EmptyTranscriptError();
  }

  return runExtractionStage({
    supabase: params.supabase,
    userId: params.userId,
    requestId: params.requestId,
    inputMode: "voice",
    transcript: sttResult.transcript,
    capturedAt: params.capturedAt,
    sttProvider: sttResult.provider,
    sttModel: sttResult.modelId,
    sttLatencyMs: sttResult.latencyMs,
    totalStart,
    cfAccountId: cfEnv.accountId,
    cfApiToken: cfEnv.apiToken,
    cfLlmModel: cfEnv.llmModel,
    audioMeta,
    preloadedCatalogPromise: catalogPromise,
  });
}

export async function runTextPipeline(params: {
  supabase: SupabaseClient;
  userId: string;
  requestId: string;
  capturedAt: string;
  text: string;
  preloadedCatalogPromise?: Promise<{
    categories: WhitelistCategory[];
    mappings: CategoryMappingRule[];
  } | null>;
}): Promise<ParsePipelineResponse> {
  const cfEnv = getCloudflareEnv();
  if (!cfEnv) {
    throw new AiNotConfiguredError();
  }

  return runExtractionStage({
    supabase: params.supabase,
    userId: params.userId,
    requestId: params.requestId,
    inputMode: "text",
    transcript: params.text.trim(),
    capturedAt: params.capturedAt,
    sttProvider: null,
    sttModel: null,
    sttLatencyMs: null,
    totalStart: Date.now(),
    cfAccountId: cfEnv.accountId,
    cfApiToken: cfEnv.apiToken,
    cfLlmModel: cfEnv.llmModel,
    preloadedCatalogPromise: params.preloadedCatalogPromise,
  });
}
