import { afterEach, describe, expect, it } from "vitest";
import {
  getCloudflareEnv,
  getConfigStatus,
  getPublicSupabaseEnv,
  getServerSupabaseServiceEnv,
} from "@/lib/env";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("env helpers", () => {
  it("trả null khi biến môi trường chưa cấu hình hoặc còn giá trị mẫu", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.CLOUDFLARE_ACCOUNT_ID = "your-cloudflare-account-id";
    process.env.CLOUDFLARE_API_TOKEN = "your-cloudflare-workers-ai-api-token";

    expect(getPublicSupabaseEnv()).toBeNull();
    expect(getServerSupabaseServiceEnv()).toBeNull();
    expect(getCloudflareEnv()).toBeNull();
    expect(getConfigStatus()).toEqual({
      supabaseConfigured: false,
      supabaseAdminConfigured: false,
      cloudflareConfigured: false,
    });
  });

  it("đọc đúng cấu hình hợp lệ và chuẩn hóa dấu gạch chéo cuối URL", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co///";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-value";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-value";
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-account-123";
    process.env.CLOUDFLARE_API_TOKEN = "cf-token-abc";

    expect(getPublicSupabaseEnv()).toEqual({
      url: "https://demo.supabase.co",
      anonKey: "anon-key-value",
    });
    expect(getServerSupabaseServiceEnv()).toEqual({
      url: "https://demo.supabase.co",
      serviceRoleKey: "service-role-value",
    });
    expect(getCloudflareEnv()).toEqual({
      accountId: "cf-account-123",
      apiToken: "cf-token-abc",
      sttModel: null,
      llmModel: null,
    });
    expect(getConfigStatus()).toEqual({
      supabaseConfigured: true,
      supabaseAdminConfigured: true,
      cloudflareConfigured: true,
    });
  });
});
