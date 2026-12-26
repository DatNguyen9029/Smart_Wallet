import { describe, expect, it } from "vitest";
import {
  applyDeterministicRules,
  rawLLMExtractionSchema,
} from "@/lib/rules/pipeline-rules";

const CATS = [
  { id: "c-food", name: "Ăn uống", type: "expense" as const },
  { id: "c-move", name: "Di chuyển", type: "expense" as const },
  { id: "c-other", name: "Chi khác", type: "expense" as const },
];

const MAPS = [
  { id: "m1", matchType: "keyword" as const, pattern: "phở", categoryId: "c-food" },
  { id: "m2", matchType: "keyword" as const, pattern: "đổ xăng", categoryId: "c-move" },
];

describe("pipeline-rules (Zod + B3 deterministic engine)", () => {
  it("từ chối JSON sai lược đồ Zod", () => {
    const bad = rawLLMExtractionSchema.safeParse({
      outcome: "extract",
      reason_code: "OK",
      amount_vnd: 45000,
    });
    expect(bad.success).toBe(false);
  });

  it("chuyển sang clarify AMBIGUOUS_SLANG kể cả khi LLM lỡ đoán số tiền cho '2 lít xăng'", () => {
    const res = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "2 lít",
        amount_vnd: 200000,
        date_expression: "hôm nay",
        category_name: "Di chuyển",
        merchant: null,
        keyword: "đổ xăng",
        note: "Đổ xăng",
        clarification_question: null,
      },
      transcript: "Hôm nay đổ 2 lít xăng",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(res.pipelineStatus).toBe("needs_clarification");
    expect(res.outcome).toBe("clarify");
    expect(res.reasonCode).toBe("AMBIGUOUS_SLANG");
    expect(res.draft.amountVnd).toBeNull();
  });

  it("tạo bản nháp chuẩn xác và không giữ ngày tương lai", () => {
    const okRes = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "bốn lăm ngàn",
        amount_vnd: 45000,
        date_expression: "sáng nay",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở sáng",
        clarification_question: null,
      },
      transcript: "Sáng nay ăn phở bốn lăm ngàn",
      capturedAt: "2026-12-26T02:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(okRes.pipelineStatus).toBe("ready_for_review");
    expect(okRes.draft.amountVnd).toBe(45000);
    expect(okRes.draft.transactionDate).toBe("2026-12-26");
    expect(okRes.draft.dateStatus).toBe("exact");
    expect(okRes.draft.categoryId).toBe("c-food");

    const futureRes = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "50k",
        amount_vnd: 50000,
        date_expression: "ngày mai",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở",
        clarification_question: null,
      },
      transcript: "Ngày mai ăn phở 50k",
      capturedAt: "2026-12-26T02:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(futureRes.pipelineStatus).toBe("needs_clarification");
    expect(futureRes.reasonCode).toBe("AMBIGUOUS_DATE");
    expect(futureRes.warnings).toContain("FUTURE_DATE_BLOCKED");
    expect(futureRes.draft.transactionDate).toBeNull();
  });

  it("giữ nguyên kết quả reject khi nhiều giao dịch trong một câu", () => {
    const res = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "MULTIPLE_TRANSACTIONS",
        transaction_type: null,
        amount_raw: null,
        amount_vnd: null,
        date_expression: null,
        category_name: null,
        merchant: null,
        keyword: null,
        note: null,
        clarification_question: null,
      },
      transcript: "Sáng ăn phở 45k, trưa uống trà sữa 35k",
      capturedAt: "2026-12-26T02:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(res.pipelineStatus).toBe("rejected");
    expect(res.outcome).toBe("reject");
    expect(res.reasonCode).toBe("MULTIPLE_TRANSACTIONS");
  });

  it("chuẩn hóa ghi chú khẩu ngữ 'Đá phở' -> 'Ăn phở' trong applyDeterministicRules", () => {
    const res = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "25 cành",
        amount_vnd: 25000,
        date_expression: "sáng nay",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Đá phở",
        clarification_question: null,
      },
      transcript: "Sáng nay đá tô phở hết 25 cành.",
      capturedAt: "2026-12-26T02:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(res.pipelineStatus).toBe("ready_for_review");
    expect(res.draft.amountVnd).toBe(25000);
    expect(res.draft.note).toBe("Ăn phở");
  });

  it("nâng AMBIGUOUS_DATE lên extract khi server đã chuẩn hóa chính xác thứ trong tuần, vẫn chặn ngày tương lai", () => {
    const resolved = applyDeterministicRules({
      raw: {
        outcome: "clarify",
        reason_code: "AMBIGUOUS_DATE",
        transaction_type: "expense",
        amount_raw: "50 ngàn",
        amount_vnd: 50000,
        date_expression: "hôm thứ năm này",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở",
        clarification_question: "Thứ năm này là ngày bao nhiêu?",
      },
      transcript: "Hôm thứ năm này tôi ăn phở hết 50 ngàn",
      capturedAt: "2026-12-26T05:30:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(resolved.pipelineStatus).toBe("ready_for_review");
    expect(resolved.outcome).toBe("extract");
    expect(resolved.reasonCode).toBe("OK");
    expect(resolved.clarificationQuestion).toBeNull();
    expect(resolved.draft.transactionDate).toBe("2026-12-24");
    expect(resolved.draft.dateStatus).toBe("exact");

    const blockedFuture = applyDeterministicRules({
      raw: {
        outcome: "clarify",
        reason_code: "AMBIGUOUS_DATE",
        transaction_type: "expense",
        amount_raw: "50 ngàn",
        amount_vnd: 50000,
        date_expression: "thứ sáu tuần này",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở",
        clarification_question: "Thứ sáu tuần này là ngày bao nhiêu?",
      },
      transcript: "Thứ sáu tuần này ăn phở 50 ngàn",
      capturedAt: "2026-12-22T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(blockedFuture.pipelineStatus).toBe("needs_clarification");
    expect(blockedFuture.warnings).toContain("FUTURE_DATE_BLOCKED");
    expect(blockedFuture.draft.transactionDate).toBeNull();
  });
});
