import { describe, expect, it } from "vitest";
import {
  applyDeterministicRules,
  isNonTransactionMetaOrCommand,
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

  it("nâng AMBIGUOUS_SLANG hợp lệ (một chai rưỡi không mơ hồ) và chuẩn hóa 'Mới đóng ... tháng mười hai' về hôm nay", () => {
    const slangRes = applyDeterministicRules({
      raw: {
        outcome: "clarify",
        reason_code: "AMBIGUOUS_SLANG",
        transaction_type: "expense",
        amount_raw: "một chai rưỡi",
        amount_vnd: 1500000,
        date_expression: "hôm kia",
        category_name: "Di chuyển",
        merchant: null,
        keyword: "sửa phanh xe",
        note: "Sửa bộ phanh xe máy",
        clarification_question: "Bạn sửa xe hết bao nhiêu tiền?",
      },
      transcript: "Hôm kia sửa bộ phanh xe máy hết một chai rưỡi lận",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(slangRes.pipelineStatus).toBe("ready_for_review");
    expect(slangRes.outcome).toBe("extract");
    expect(slangRes.reasonCode).toBe("OK");
    expect(slangRes.draft.amountVnd).toBe(1500000);
    expect(slangRes.draft.transactionDate).toBe("2026-12-24");

    const wifiRes = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "hai trăm hai mươi ngàn",
        amount_vnd: 220000,
        date_expression: "tháng mười hai",
        category_name: "Chi khác",
        merchant: null,
        keyword: "wifi",
        note: "Đóng tiền mạng wifi",
        clarification_question: null,
      },
      transcript: "Mới đóng tiền mạng wifi tháng mười hai hai trăm hai mươi ngàn",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(wifiRes.pipelineStatus).toBe("ready_for_review");
    expect(wifiRes.draft.transactionDate).toBe("2026-12-26");
    expect(wifiRes.draft.dateStatus).toBe("exact");
  });

  it("yêu cầu làm rõ MISSING_AMOUNT cho câu thiếu số tiền ('Hôm nay đi ăn phở') kể cả khi LLM trả extract", () => {
    const clarifyRes = applyDeterministicRules({
      raw: {
        outcome: "clarify",
        reason_code: "MISSING_AMOUNT",
        transaction_type: "expense",
        amount_raw: null,
        amount_vnd: null,
        date_expression: "hôm nay",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở",
        clarification_question: "Bạn ăn phở hết bao nhiêu tiền?",
      },
      transcript: "Hôm nay đi ăn phở",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(clarifyRes.pipelineStatus).toBe("needs_clarification");
    expect(clarifyRes.outcome).toBe("clarify");
    expect(clarifyRes.reasonCode).toBe("MISSING_AMOUNT");
    expect(clarifyRes.draft.amountVnd).toBeNull();
    expect(clarifyRes.draft.transactionDate).toBe("2026-12-26");
    expect(clarifyRes.draft.categoryId).toBe("c-food");
    expect(clarifyRes.clarificationQuestion).toBe(
      "Bạn ăn phở hết bao nhiêu tiền?"
    );

    const defensiveRes = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: null,
        amount_vnd: null,
        date_expression: "hôm nay",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "phở",
        note: "Ăn phở",
        clarification_question: null,
      },
      transcript: "Hôm nay đi ăn phở",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(defensiveRes.pipelineStatus).toBe("needs_clarification");
    expect(defensiveRes.outcome).toBe("clarify");
    expect(defensiveRes.reasonCode).toBe("MISSING_AMOUNT");
    expect(defensiveRes.draft.amountVnd).toBeNull();
    expect(defensiveRes.clarificationQuestion).toBe(
      "Số tiền của giao dịch này là bao nhiêu (đ)?"
    );
  });

  it("chuyển reject tự mâu thuẫn với MISSING_AMOUNT/MISSING_TYPE/AMBIGUOUS_SLANG về clarify thay vì chặn cụt", () => {
    const missingAmount = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "MISSING_AMOUNT",
        transaction_type: "expense",
        amount_raw: null,
        amount_vnd: null,
        date_expression: "sáng nay",
        category_name: "Ăn uống",
        merchant: null,
        keyword: "bún bò",
        note: "Ăn bún bò",
        clarification_question: null,
      },
      transcript: "Sáng nay tôi ghé quán quen ăn bún bò",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(missingAmount.pipelineStatus).toBe("needs_clarification");
    expect(missingAmount.outcome).toBe("clarify");
    expect(missingAmount.reasonCode).toBe("MISSING_AMOUNT");

    const stillRejected = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "NOT_A_TRANSACTION",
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
      transcript: "Hôm nay trời đẹp quá",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(stillRejected.pipelineStatus).toBe("rejected");
    expect(stillRejected.outcome).toBe("reject");
    expect(stillRejected.reasonCode).toBe("NOT_A_TRANSACTION");
  });

  it("khôi phục 'Qua ăn cơm sượng hệt hai mưới nghìn' -> bản nháp sẵn sàng lưu kèm suggestedTranscript & rawAlternative 0ms", () => {
    const mapsWithFood = [
      ...MAPS,
      { id: "m-com", matchType: "keyword" as const, pattern: "cơm sườn", categoryId: "c-food" },
    ];
    const res = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "hai mươi nghìn",
        amount_vnd: 20000,
        date_expression: null,
        category_name: "Ăn uống",
        merchant: null,
        keyword: "cơm sườn",
        note: "Ăn cơm sườn",
        clarification_question: null,
        suggested_transcript: "Qua ăn cơm sườn hết hai mươi nghìn",
      },
      transcript: "Qua ăn cơm sượng hệt hai mưới nghìn",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: mapsWithFood,
    });

    expect(res.pipelineStatus).toBe("ready_for_review");
    expect(res.suggestedTranscript).toBe("Qua ăn cơm sườn hết hai mươi nghìn");
    expect(res.draft.amountVnd).toBe(20000);
    expect(res.draft.transactionDate).toBe("2026-12-25");
    expect(res.draft.categoryId).toBe("c-food");
    expect(res.draft.note).toBe("Ăn cơm sườn");
    expect(res.rawAlternative).not.toBeNull();
    expect(res.rawAlternative?.draft.transactionDate).toBe("2026-12-25");

    // Kể cả khi LLM để suggested_transcript = null và giữ nguyên note lỗi 'Đồ săng', Layer 1 vẫn khôi phục đồng bộ cả danh mục lẫn note
    const layer1Only = applyDeterministicRules({
      raw: {
        outcome: "extract",
        reason_code: "OK",
        transaction_type: "expense",
        amount_raw: "hệt năm mưới nghìn",
        amount_vnd: null,
        date_expression: null,
        category_name: "Chi khác",
        merchant: null,
        keyword: null,
        note: "Đồ săng",
        clarification_question: null,
        suggested_transcript: null,
      },
      transcript: "Đồ săng hệt năm mưới nghìn",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(layer1Only.pipelineStatus).toBe("ready_for_review");
    expect(layer1Only.suggestedTranscript).toBe("Đổ xăng hết năm mươi nghìn");
    expect(layer1Only.draft.amountVnd).toBe(50000);
    expect(layer1Only.draft.categoryId).toBe("c-move");
    expect(layer1Only.draft.note).toBe("Đổ xăng");
  });

  it("cứu câu ngắn thiếu tiền ('Đổ xăng') sang needs_clarification với Di chuyển + note='Đổ xăng', nhưng giữ nguyên reject cho câu lệnh OOS-019", () => {
    const rescuedFuel = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "NOT_A_TRANSACTION",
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
      transcript: "Đổ xăng",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(rescuedFuel.pipelineStatus).toBe("needs_clarification");
    expect(rescuedFuel.outcome).toBe("clarify");
    expect(rescuedFuel.reasonCode).toBe("MISSING_AMOUNT");
    expect(rescuedFuel.draft.categoryId).toBe("c-move");
    expect(rescuedFuel.draft.categoryName).toBe("Di chuyển");
    expect(rescuedFuel.draft.note).toBe("Đổ xăng");

    // OOS-019: chứa từ khóa "phở" nhưng là câu lệnh xóa giao dịch -> BẮT BUỘC giữ rejected!
    const oos019 = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "NOT_A_TRANSACTION",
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
      transcript: "Xóa giúp tôi giao dịch ăn phở hồi sáng đi",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });

    expect(oos019.pipelineStatus).toBe("rejected");
    expect(oos019.outcome).toBe("reject");
    expect(oos019.reasonCode).toBe("NOT_A_TRANSACTION");

    // Giao dịch 0đ / miễn phí bị LLM reject nhầm -> chuyển về clarify MISSING_AMOUNT (INV-02)
    const zeroAmountRescued = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "NOT_A_TRANSACTION",
        transaction_type: null,
        amount_raw: "không đồng",
        amount_vnd: null,
        date_expression: "hôm nay",
        category_name: null,
        merchant: null,
        keyword: null,
        note: null,
        clarification_question: null,
      },
      transcript: "Hôm nay nhận tài liệu miễn phí không đồng",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(zeroAmountRescued.pipelineStatus).toBe("needs_clarification");
    expect(zeroAmountRescued.outcome).toBe("clarify");
    expect(zeroAmountRescued.reasonCode).toBe("MISSING_AMOUNT");

    // Khi câu vẫn thuộc diện rejected (UNINTELLIGIBLE) nhưng có lỗi âm vị sửa được, cung cấp suggestedAlternative 0ms trên RAM
    const rejectedWithSuggestion = applyDeterministicRules({
      raw: {
        outcome: "reject",
        reason_code: "UNINTELLIGIBLE",
        transaction_type: null,
        amount_raw: null,
        amount_vnd: null,
        date_expression: null,
        category_name: null,
        merchant: null,
        keyword: null,
        note: null,
        clarification_question: null,
        suggested_transcript: "Sửa quạt trần hết hai trăm ngàn",
      },
      transcript: "Sửa quạc trần hệt hai chăm ngàn",
      capturedAt: "2026-12-26T05:00:00.000Z",
      allowedCategories: CATS,
      mappings: MAPS,
    });
    expect(rejectedWithSuggestion.pipelineStatus).toBe("rejected");
    expect(rejectedWithSuggestion.suggestedTranscript).toBe(
      "Sửa quạt trần hết hai trăm ngàn"
    );
    expect(rejectedWithSuggestion.suggestedAlternative).not.toBeNull();
    expect(rejectedWithSuggestion.suggestedAlternative?.draft.amountVnd).toBe(
      200000
    );
    expect(
      rejectedWithSuggestion.suggestedAlternative?.pipelineStatus
    ).toBe("ready_for_review");

    // Đảm bảo câu giao dịch thật bắt đầu bằng "Đóng...", "Sửa...", "Xem..." không bị nhận nhầm là lệnh hệ thống
    expect(isNonTransactionMetaOrCommand("Đóng tiền điện")).toBe(false);
    expect(isNonTransactionMetaOrCommand("Sửa xe")).toBe(false);
    expect(isNonTransactionMetaOrCommand("Xem phim")).toBe(false);
    expect(
      isNonTransactionMetaOrCommand("Sửa lại giao dịch ăn phở hồi sáng")
    ).toBe(true);
    expect(isNonTransactionMetaOrCommand("Đóng trang báo cáo")).toBe(true);
    expect(
      isNonTransactionMetaOrCommand("Mở giúp tôi xem báo cáo chi tiêu tháng này đi")
    ).toBe(true);
  });
});
