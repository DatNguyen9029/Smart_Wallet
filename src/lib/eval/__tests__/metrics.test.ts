import { describe, expect, it } from "vitest";
import {
  computeCer,
  computeClarificationMetrics,
  computeDescriptiveStats,
  computeMacroF1,
  computeWer,
  normalizeVietnameseForWer,
} from "@/lib/eval/metrics";

describe("eval/metrics (TEST_PLAN.md §5.3)", () => {
  it("chuẩn hóa chính tả cho WER/CER nhưng KHÔNG quy đổi số tiền sang chữ số", () => {
    expect(normalizeVietnameseForWer("Sáng nay, ăn phở bốn lăm ngàn!")).toBe(
      "sáng nay ăn phở bốn lăm ngàn"
    );
    expect(
      computeWer("Sáng nay ăn phở bốn lăm ngàn.", "sáng nay ăn phở bốn lăm ngàn")
    ).toBe(0);
    expect(computeWer("ăn phở bò", "ăn bún bò")).toBeCloseTo(1 / 3, 5);
    expect(computeCer("phở", "phở")).toBe(0);
    expect(computeCer("cafe", "cà phê")).toBeGreaterThan(0);
  });

  it("tính đúng Macro-F1 và confusion matrix", () => {
    const res = computeMacroF1([
      { truth: "Ăn uống", pred: "Ăn uống" },
      { truth: "Ăn uống", pred: "Di chuyển" },
      { truth: "Di chuyển", pred: "Di chuyển" },
      { truth: "Di chuyển", pred: "Di chuyển" },
    ]);
    expect(res.perClass["Ăn uống"].recall).toBeCloseTo(0.5, 5);
    expect(res.perClass["Ăn uống"].precision).toBeCloseTo(1.0, 5);
    expect(res.perClass["Di chuyển"].recall).toBeCloseTo(1.0, 5);
    expect(res.macroF1).toBeGreaterThan(0.7);
    expect(res.confusionMatrix["Ăn uống"]["Di chuyển"]).toBe(1);
  });

  it("tính đúng chỉ số hành vi làm rõ và thống kê mô tả", () => {
    const c = computeClarificationMetrics([
      { truthAction: "clarify", predAction: "clarify" },
      { truthAction: "clarify", predAction: "extract" },
      { truthAction: "extract", predAction: "clarify" },
      { truthAction: "extract", predAction: "extract" },
    ]);
    expect(c.safeClarificationRate).toBe(0.5);
    expect(c.falseExtractionCount).toBe(1);
    expect(c.falseClarificationCount).toBe(1);

    const stats = computeDescriptiveStats([100, 200, 300, 400]);
    expect(stats.count).toBe(4);
    expect(stats.mean).toBe(250);
    expect(stats.median).toBe(250);
    expect(stats.min).toBe(100);
    expect(stats.max).toBe(400);
  });
});
