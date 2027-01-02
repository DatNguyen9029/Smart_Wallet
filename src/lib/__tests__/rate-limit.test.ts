import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_TRACKED_KEYS,
  checkRateLimit,
  resetRateLimitStore,
} from "@/lib/api/rate-limit";

describe("api/rate-limit", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("cho phép tối đa đúng ngưỡng limit trong cửa sổ thời gian", () => {
    const t0 = 1_000_000;
    expect(checkRateLimit("u1", { limit: 2, windowMs: 60_000, nowMs: t0 })).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(
      checkRateLimit("u1", { limit: 2, windowMs: 60_000, nowMs: t0 + 1_000 })
    ).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });
    expect(
      checkRateLimit("u1", { limit: 2, windowMs: 60_000, nowMs: t0 + 2_000 })
    ).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 58,
    });
  });

  it("tự mở lại sau khi qua cửa sổ thời gian", () => {
    const t0 = 2_000_000;
    expect(checkRateLimit("u2", { limit: 1, windowMs: 10_000, nowMs: t0 }).allowed).toBe(true);
    expect(checkRateLimit("u2", { limit: 1, windowMs: 10_000, nowMs: t0 + 5_000 }).allowed).toBe(false);
    expect(checkRateLimit("u2", { limit: 1, windowMs: 10_000, nowMs: t0 + 10_000 }).allowed).toBe(true);
  });

  it("cô lập độc lập giữa các key/người dùng khác nhau", () => {
    const t0 = 3_000_000;
    expect(checkRateLimit("voice:a", { limit: 1, windowMs: 60_000, nowMs: t0 }).allowed).toBe(true);
    expect(checkRateLimit("voice:a", { limit: 1, windowMs: 60_000, nowMs: t0 }).allowed).toBe(false);
    expect(checkRateLimit("voice:b", { limit: 1, windowMs: 60_000, nowMs: t0 }).allowed).toBe(true);
  });

  it("dọn khóa cũ và giữ hoạt động ổn định khi vượt MAX_TRACKED_KEYS", () => {
    const t0 = 4_000_000;
    for (let i = 0; i < MAX_TRACKED_KEYS + 25; i += 1) {
      const res = checkRateLimit(`key:${i}`, {
        limit: 5,
        windowMs: 60_000,
        nowMs: t0 + (i < 50 ? 0 : 70_000),
      });
      expect(res.allowed).toBe(true);
    }
    const latest = checkRateLimit("key:new", {
      limit: 5,
      windowMs: 60_000,
      nowMs: t0 + 70_000,
    });
    expect(latest.allowed).toBe(true);
  });
});
