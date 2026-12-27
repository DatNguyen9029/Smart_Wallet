import { describe, expect, it } from "vitest";
import {
  appendVndDigit,
  appendVndOperator,
  appendVndZeros,
  backspaceVndInput,
  canAppendVndZeros,
  commitVndExpression,
  evaluateVndAmountInput,
  isVndAmountInputWithinLimit,
  MAX_VND_AMOUNT,
} from "@/lib/format/amount-keypad";

describe("amount keypad helpers (đồng)", () => {
  it("nhập chữ số, bỏ số 0 đứng đầu và tự chèn dấu chấm phần ngàn", () => {
    expect(appendVndDigit("", "0")).toBe("");
    expect(appendVndDigit("", "4")).toBe("4");
    expect(appendVndDigit("4", "5")).toBe("45");
    expect(appendVndDigit("45", "0")).toBe("450");
    expect(appendVndDigit("450", "0")).toBe("4.500");
    expect(appendVndDigit("45.000", "0")).toBe("450.000");
    expect(appendVndDigit("45.000", "x")).toBe("45.000");
  });

  it("ghép toán tử và thay toán tử khi bấm liên tiếp", () => {
    expect(appendVndOperator("", "+")).toBe("");
    expect(appendVndOperator("25.000", "+")).toBe("25.000 +");
    expect(appendVndOperator("25.000 +", "*")).toBe("25.000 *");
    expect(appendVndOperator("25.000 +", "/")).toBe("25.000 /");
    expect(appendVndDigit("25.000 +", "5")).toBe("25.000 + 5");
    expect(appendVndDigit("25.000 + 0", "5")).toBe("25.000 + 5");
  });

  it("nút +000 thêm ba số 0 vào toán hạng hiện tại", () => {
    expect(appendVndZeros("")).toBe("");
    expect(appendVndZeros("45")).toBe("45.000");
    expect(appendVndZeros("25.000 + 5")).toBe("25.000 + 5.000");
    expect(appendVndZeros("25.000 + 0")).toBe("25.000 + 0");
    expect(appendVndZeros("25.000 +")).toBe("25.000 +");

    expect(canAppendVndZeros("")).toBe(false);
    expect(canAppendVndZeros("0")).toBe(false);
    expect(canAppendVndZeros("25.000 +")).toBe(false);
    expect(canAppendVndZeros("25.000 + 0")).toBe(false);
    expect(canAppendVndZeros("45")).toBe(true);
  });

  it("xóa một ký tự qua số và toán tử", () => {
    expect(backspaceVndInput("")).toBe("");
    expect(backspaceVndInput("45.000")).toBe("4.500");
    expect(backspaceVndInput("4.500")).toBe("450");
    expect(backspaceVndInput("450")).toBe("45");
    expect(backspaceVndInput("45")).toBe("4");
    expect(backspaceVndInput("4")).toBe("");
    expect(backspaceVndInput("25.000 +")).toBe("25.000");
    expect(backspaceVndInput("25.000 + 5")).toBe("25.000 +");
  });

  it("tính kết quả biểu thức theo đơn vị đồng, không nhân 1.000", () => {
    expect(evaluateVndAmountInput("45.000")).toBe(45000);
    expect(evaluateVndAmountInput("25.000 + 5.000")).toBe(30000);
    expect(evaluateVndAmountInput("100.000 / 3")).toBe(33333);
    expect(evaluateVndAmountInput("2 + 3 * 4")).toBe(14);
    expect(evaluateVndAmountInput("5 / 0")).toBeNull();
    expect(evaluateVndAmountInput("2 - 5")).toBeNull();
    expect(evaluateVndAmountInput("25.000 +")).toBeNull();
    expect(commitVndExpression("25.000 + 5.000")).toBe("30.000");
    expect(commitVndExpression("25.000 +")).toBeNull();
  });

  it("chặn số tiền vượt giới hạn 1.000.000.000.000 đ", () => {
    expect(isVndAmountInputWithinLimit("1.000.000.000.000")).toBe(true);
    expect(isVndAmountInputWithinLimit("1.000.000.000.001")).toBe(false);
    expect(isVndAmountInputWithinLimit("999.000.000.000 + 2.000.000.000")).toBe(
      true
    );

    const nearMax = "999.999.999.999";
    expect(appendVndDigit(nearMax, "9")).toBe(nearMax);
    expect(appendVndZeros("1.000.000.000")).toBe("1.000.000.000.000");
    expect(appendVndZeros("10.000.000.000")).toBe("10.000.000.000");
    expect(canAppendVndZeros("10.000.000.000")).toBe(false);
    expect(evaluateVndAmountInput(MAX_VND_AMOUNT.toString())).toBe(
      MAX_VND_AMOUNT
    );
    expect(evaluateVndAmountInput("1.000.000.000.000 + 1")).toBeNull();
  });
});
