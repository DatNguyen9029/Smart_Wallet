import { describe, expect, it } from "vitest";
import {
  evaluateVndExpression,
  evaluateVndThousandsExpression,
  formatVnd,
  formatVndExpressionInput,
  formatVndInput,
  formatVndNumber,
  formatVndThousandsExpressionInput,
  formatVndToThousands,
  parseVndInput,
  parseVndThousandsInput,
} from "@/lib/format/currency";

describe("currency formatting (VND)", () => {
  it("formatVndNumber tách phần ngàn bằng dấu chấm không phụ thuộc locale", () => {
    expect(formatVndNumber(0)).toBe("0");
    expect(formatVndNumber(50000)).toBe("50.000");
    expect(formatVndNumber(500000)).toBe("500.000");
    expect(formatVndNumber(12345678)).toBe("12.345.678");
    expect(formatVndNumber(-1200000)).toBe("-1.200.000");
    expect(formatVndNumber("00050000")).toBe("50.000");
    expect(formatVndNumber(null)).toBe("");
    expect(formatVndNumber(undefined)).toBe("");
    expect(formatVndNumber("")).toBe("");
  });

  it("formatVndInput chỉ giữ chữ số và tự chèn dấu chấm phần ngàn", () => {
    expect(formatVndInput("")).toBe("");
    expect(formatVndInput("0")).toBe("");
    expect(formatVndInput("50000")).toBe("50.000");
    expect(formatVndInput("50.0000")).toBe("500.000");
    expect(formatVndInput("0050,000 VND")).toBe("50.000");
    expect(formatVndInput("abc")).toBe("");
  });

  it("formatVnd trả về chuỗi có đơn vị VND viết hoa", () => {
    expect(formatVnd(50000)).toBe("50.000 VND");
    expect(formatVnd(500000)).toBe("500.000 VND");
    expect(formatVnd(0)).toBe("0 VND");
    expect(formatVnd(-25000)).toBe("-25.000 VND");
  });

  it("parseVndInput trả số nguyên dương hợp lệ hoặc null", () => {
    expect(parseVndInput("50.000")).toBe(50000);
    expect(parseVndInput("1.250.000")).toBe(1250000);
    expect(parseVndInput("45000")).toBe(45000);
    expect(parseVndInput("0")).toBeNull();
    expect(parseVndInput("")).toBeNull();
    expect(parseVndInput("abc")).toBeNull();
    expect(parseVndInput("99999999999999999999")).toBeNull();
  });

  it("hỗ trợ định dạng và đánh giá an toàn phép tính + - * /", () => {
    expect(formatVndExpressionInput("45000+15000*2")).toBe("45.000 + 15.000 * 2");
    expect(formatVndExpressionInput("+50000--10000")).toBe("50.000 - 10.000");
    expect(formatVndExpressionInput("100000÷4")).toBe("100.000 / 4");
    expect(formatVndExpressionInput("25000×3")).toBe("25.000 * 3");

    expect(evaluateVndExpression("45.000 + 15.000 * 2")).toBe(75000);
    expect(evaluateVndExpression("100.000 - 35.000")).toBe(65000);
    expect(evaluateVndExpression("100.000 / 3")).toBe(33333);
    expect(evaluateVndExpression("100.000 / 0")).toBeNull();
    expect(evaluateVndExpression("10.000 - 20.000")).toBeNull();
    expect(evaluateVndExpression("50.000 +")).toBeNull();

    expect(parseVndInput("35.000 + 15.000")).toBe(50000);
    expect(parseVndInput("25.000 × 2")).toBe(50000);
  });

  it("chuyển đổi và tính toán theo đơn vị nghìn đồng (.000 VND)", () => {
    expect(formatVndToThousands(45000)).toBe("45");
    expect(formatVndToThousands(45500)).toBe("45,5");
    expect(formatVndToThousands(2000000)).toBe("2.000");
    expect(formatVndToThousands(1250500)).toBe("1.250,5");
    expect(formatVndToThousands(0)).toBe("");
    expect(formatVndToThousands(null)).toBe("");

    expect(formatVndThousandsExpressionInput("2000+500")).toBe("2.000 + 500");
    expect(formatVndThousandsExpressionInput("45,5+4,5")).toBe("45,5 + 4,5");
    expect(formatVndThousandsExpressionInput("2+3")).toBe("2 + 3");

    expect(evaluateVndThousandsExpression("2 + 3")).toBe(5000);
    expect(evaluateVndThousandsExpression("45")).toBe(45000);
    expect(evaluateVndThousandsExpression("2.000")).toBe(2000000);
    expect(evaluateVndThousandsExpression("45,5 + 4,5")).toBe(50000);
    expect(evaluateVndThousandsExpression("10 / 4")).toBe(2500);
    expect(evaluateVndThousandsExpression("2 + 3 * 4")).toBe(14000);
    expect(evaluateVndThousandsExpression("5 / 0")).toBeNull();
    expect(evaluateVndThousandsExpression("2 - 5")).toBeNull();
    expect(evaluateVndThousandsExpression("2 +")).toBeNull();

    expect(parseVndThousandsInput("2 + 3")).toBe(5000);
  });
});
