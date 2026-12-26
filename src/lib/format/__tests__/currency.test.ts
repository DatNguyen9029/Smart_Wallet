import { describe, expect, it } from "vitest";
import {
  formatVnd,
  formatVndInput,
  formatVndNumber,
  parseVndInput,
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
});
