import { describe, expect, it } from "vitest";
import {
  RESEARCH_PROMPT_BATCHES,
  getResearchBatchByIndex,
} from "@/lib/research/prompt-bank";
import {
  DEV_PILOT_PROMPT_SET,
  generateParticipantCode,
  generateWithdrawalCode,
  hashWithdrawalCode,
  normalizeWithdrawalCode,
} from "@/lib/research/research-utils";

describe("research-utils (giả danh hóa & mã rút lui D-15)", () => {
  it("sinh đúng định dạng mã P-XXXX và W-XXXX-XXXX không chứa ký tự gây nhầm", () => {
    const p = generateParticipantCode();
    const w = generateWithdrawalCode();
    expect(p).toMatch(/^P-[A-Z2-9]{4}$/);
    expect(w).toMatch(/^W-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it("băm SHA-256 nhất quán không phân biệt chữ hoa/thường và khoảng trắng", () => {
    expect(normalizeWithdrawalCode("  w-ab23-cd45 ")).toBe("W-AB23-CD45");
    expect(normalizeWithdrawalCode("INVALID")).toBeNull();
    expect(hashWithdrawalCode("w-ab23-cd45")).toBe(
      hashWithdrawalCode("W-AB23-CD45")
    );
  });

  it("tập câu pilot gồm đúng 10 câu (4 rõ, 3 tự nhiên, 3 khó) từ tập Dev", () => {
    expect(DEV_PILOT_PROMPT_SET).toHaveLength(10);
    expect(
      DEV_PILOT_PROMPT_SET.filter((s) => s.difficulty === "clear")
    ).toHaveLength(4);
    expect(
      DEV_PILOT_PROMPT_SET.filter((s) => s.difficulty === "natural")
    ).toHaveLength(3);
    expect(
      DEV_PILOT_PROMPT_SET.filter((s) => s.difficulty === "hard")
    ).toHaveLength(3);
    expect(DEV_PILOT_PROMPT_SET.every((s) => s.id.startsWith("DEV-"))).toBe(
      true
    );
  });

  it("chia đủ 10 lô x 10 câu (50 DEV + 50 TEST speaker-disjoint), không trùng câu và không lộ nhãn vàng", () => {
    expect(RESEARCH_PROMPT_BATCHES).toHaveLength(10);
    const seenIds = new Set<string>();
    let devCount = 0;
    let testCount = 0;

    for (const batch of RESEARCH_PROMPT_BATCHES) {
      expect(batch.prompts).toHaveLength(10);
      expect(batch.prompts.filter((s) => s.difficulty === "clear")).toHaveLength(4);
      expect(batch.prompts.filter((s) => s.difficulty === "natural")).toHaveLength(3);
      expect(batch.prompts.filter((s) => s.difficulty === "hard")).toHaveLength(3);

      for (const prompt of batch.prompts) {
        expect(Object.keys(prompt).sort()).toEqual(["difficulty", "id", "text"]);
        expect(seenIds.has(prompt.id)).toBe(false);
        seenIds.add(prompt.id);
        if (batch.split === "dev") {
          expect(prompt.id.startsWith("DEV-")).toBe(true);
          devCount += 1;
        } else {
          expect(prompt.id.startsWith("TEST-")).toBe(true);
          testCount += 1;
        }
      }
    }

    expect(seenIds.size).toBe(100);
    expect(devCount).toBe(50);
    expect(testCount).toBe(50);
    expect(getResearchBatchByIndex(0).split).toBe("dev");
    expect(getResearchBatchByIndex(1).split).toBe("test");
    expect(getResearchBatchByIndex(10).batchIndex).toBe(0);
  });
});
