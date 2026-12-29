import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isForbiddenUrl, shouldCacheRequest } from "@/lib/pwa/cache-policy";

const ORIGIN = "https://smart-wallet.example.com";

describe("PWA Service Worker cache policy (INV-08)", () => {
  it("không bao giờ cache API, admin, login, auth, research hoặc signed URL", () => {
    const blockedUrls = [
      `${ORIGIN}/api/transactions`,
      `${ORIGIN}/api/ai/parse-voice`,
      `${ORIGIN}/admin`,
      `${ORIGIN}/admin/users`,
      `${ORIGIN}/login`,
      `${ORIGIN}/auth/callback`,
      `${ORIGIN}/research`,
      `${ORIGIN}/storage/v1/object/sign/app-audio/clip.webm`,
      `${ORIGIN}/icons/icon-192.png?token=secret`,
      `${ORIGIN}/icons/icon-192.png?access_token=jwt`,
      "https://other-origin.example.com/_next/static/chunk.js",
    ];

    for (const url of blockedUrls) {
      expect(isForbiddenUrl(url, ORIGIN)).toBe(true);
      expect(shouldCacheRequest({ url, origin: ORIGIN, method: "GET" })).toBe(
        false
      );
    }
  });

  it("không cache non-GET hoặc phản hồi audio/*", () => {
    expect(
      shouldCacheRequest({
        url: `${ORIGIN}/icons/icon-192.png`,
        origin: ORIGIN,
        method: "POST",
      })
    ).toBe(false);

    expect(
      shouldCacheRequest({
        url: `${ORIGIN}/_next/static/media/sample.webm`,
        origin: ORIGIN,
        method: "GET",
        contentType: "audio/webm",
      })
    ).toBe(false);
  });

  it("chỉ cho phép cache app shell tĩnh và /_next/static/*", () => {
    const allowedUrls = [
      `${ORIGIN}/offline`,
      `${ORIGIN}/manifest.webmanifest`,
      `${ORIGIN}/icons/icon-192.png`,
      `${ORIGIN}/icons/icon-512.png`,
      `${ORIGIN}/icons/icon-maskable-512.png`,
      `${ORIGIN}/_next/static/chunks/app-123.js`,
      `${ORIGIN}/icons/apple-touch-icon.png`,
    ];

    for (const url of allowedUrls) {
      expect(shouldCacheRequest({ url, origin: ORIGIN, method: "GET" })).toBe(
        true
      );
    }
  });

  it("public/sw.js chứa đầy đủ quy tắc loại trừ /api/ và /admin", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const swContent = fs.readFileSync(swPath, "utf8");
    expect(swContent).toContain('"/api/"');
    expect(swContent).toContain('"/admin"');
    expect(swContent).toContain('"/login"');
    expect(swContent).toContain('"/storage/v1/object/sign/"');
    expect(swContent).toContain('"/offline"');
  });
});
