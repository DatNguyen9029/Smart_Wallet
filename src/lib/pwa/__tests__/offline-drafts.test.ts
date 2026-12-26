import { describe, expect, it } from "vitest";
import {
  OFFLINE_DRAFT_TTL_MS,
  isOfflineDraftExpired,
} from "@/lib/pwa/offline-drafts";

describe("offline-drafts TTL (INV-08)", () => {
  it("hết hạn đúng sau 24 giờ", () => {
    const base = 1_700_000_000_000;
    const draft = {
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      text: "Ăn sáng 30k",
      createdAt: base,
      expiresAt: base + OFFLINE_DRAFT_TTL_MS,
    };

    expect(OFFLINE_DRAFT_TTL_MS).toBe(24 * 60 * 60 * 1000);
    expect(isOfflineDraftExpired(draft, base + OFFLINE_DRAFT_TTL_MS - 1)).toBe(
      false
    );
    expect(isOfflineDraftExpired(draft, base + OFFLINE_DRAFT_TTL_MS)).toBe(
      true
    );
  });
});
