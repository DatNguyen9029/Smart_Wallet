/**
 * Đọc biến môi trường an toàn cho Ví Thông Minh (Smart Wallet).
 * - Không bao giờ in hoặc trả giá trị bí mật ra log/client.
 * - Các biến server-only có guard chặn chạy ở trình duyệt.
 */

export interface PublicSupabaseEnv {
  url: string;
  anonKey: string;
}

export interface ServerSupabaseServiceEnv {
  url: string;
  serviceRoleKey: string;
}

export interface CloudflareEnv {
  accountId: string;
  apiToken: string;
  sttModel: string | null;
  llmModel: string | null;
}

export interface ConfigStatus {
  supabaseConfigured: boolean;
  supabaseAdminConfigured: boolean;
  cloudflareConfigured: boolean;
}

function isNonEmpty(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0 && !value.includes("your-");
}

function assertServerSide(label: string): void {
  if (typeof window !== "undefined") {
    throw new Error(`Không được truy cập biến bí mật server (${label}) trên trình duyệt.`);
  }
}

export function getPublicSupabaseEnv(): PublicSupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isNonEmpty(url) || !isNonEmpty(anonKey)) {
    return null;
  }

  return {
    url: url.trim().replace(/\/+$/, ""),
    anonKey: anonKey.trim(),
  };
}

export function getServerSupabaseServiceEnv(): ServerSupabaseServiceEnv | null {
  assertServerSide("SUPABASE_SERVICE_ROLE_KEY");

  const publicEnv = getPublicSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!publicEnv || !isNonEmpty(serviceRoleKey)) {
    return null;
  }

  return {
    url: publicEnv.url,
    serviceRoleKey: serviceRoleKey.trim(),
  };
}

export function getCloudflareEnv(): CloudflareEnv | null {
  assertServerSide("CLOUDFLARE_API_TOKEN");

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!isNonEmpty(accountId) || !isNonEmpty(apiToken)) {
    return null;
  }

  const sttModel = process.env.CLOUDFLARE_STT_MODEL;
  const llmModel = process.env.CLOUDFLARE_LLM_MODEL;

  return {
    accountId: accountId.trim(),
    apiToken: apiToken.trim(),
    sttModel: isNonEmpty(sttModel) ? sttModel.trim() : null,
    llmModel: isNonEmpty(llmModel) ? llmModel.trim() : null,
  };
}

export function isResearchCollectionEnabled(): boolean {
  assertServerSide("RESEARCH_COLLECTION_ENABLED");
  return process.env.RESEARCH_COLLECTION_ENABLED === "true";
}

export function getConfigStatus(): ConfigStatus {
  const publicSupabase = getPublicSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cfToken = process.env.CLOUDFLARE_API_TOKEN;

  return {
    supabaseConfigured: publicSupabase !== null,
    supabaseAdminConfigured: publicSupabase !== null && isNonEmpty(serviceKey),
    cloudflareConfigured: isNonEmpty(cfAccount) && isNonEmpty(cfToken),
  };
}
