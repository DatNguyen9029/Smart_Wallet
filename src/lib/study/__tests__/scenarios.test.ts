import { describe, expect, it } from "vitest";
import {
  STUDY_SCENARIOS,
  STUDY_USER_ASSIGNMENTS,
  evaluateTrialAccuracy,
  getMethodOrderForGroup,
} from "@/lib/study/scenarios";

describe("RQ3 user study AB/BA protocol", () => {
  it("cân bằng chính xác 5 AB và 5 BA cho U-01..U-10", () => {
    const groups = Object.values(STUDY_USER_ASSIGNMENTS);
    expect(groups.filter((g) => g === "AB")).toHaveLength(5);
    expect(groups.filter((g) => g === "BA")).toHaveLength(5);
    expect(getMethodOrderForGroup("AB")).toEqual(["manual", "voice"]);
    expect(getMethodOrderForGroup("BA")).toEqual(["voice", "manual"]);
  });

  it("chấm chính xác giao dịch khớp 5 thẻ chuẩn T1..T5", () => {
    const t2 = STUDY_SCENARIOS[1]; // hôm qua, 60.000đ, Di chuyển
    expect(
      evaluateTrialAccuracy(
        t2,
        {
          transactionType: "expense",
          amountVnd: 60_000,
          categoryName: "Di chuyển",
          transactionDate: "2026-12-25",
        },
        "2026-12-26"
      )
    ).toBe(true);

    expect(
      evaluateTrialAccuracy(
        t2,
        {
          transactionType: "expense",
          amountVnd: 60_000,
          categoryName: "Ăn uống",
          transactionDate: "2026-12-25",
        },
        "2026-12-26"
      )
    ).toBe(false);
  });
});
