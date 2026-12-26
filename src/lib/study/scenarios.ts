import { addDaysToIsoDate } from "@/lib/rules/date-normalizer";

/**
 * Bộ 5 thẻ tình huống trung tính và bảng phân công AB/BA cố định cho khảo sát RQ3
 * (docs/USER_STUDY_PROTOCOL.md §3–4).
 */

export type StudyUserCode =
  | "U-01"
  | "U-02"
  | "U-03"
  | "U-04"
  | "U-05"
  | "U-06"
  | "U-07"
  | "U-08"
  | "U-09"
  | "U-10";

export type StudyOrderGroup = "AB" | "BA";
export type StudyMethod = "manual" | "voice";
export type StudyTaskId = "T1" | "T2" | "T3" | "T4" | "T5";

export interface StudyScenario {
  taskId: StudyTaskId;
  transactionType: "expense" | "income";
  amountVnd: number;
  dateOffsetDays: number; // 0 = hôm nay, -1 = hôm qua, -2 = hôm kia
  dateLabel: string;
  categoryName: string;
  summary: string;
}

export const STUDY_SCENARIOS: StudyScenario[] = [
  {
    taskId: "T1",
    transactionType: "expense",
    amountVnd: 45_000,
    dateOffsetDays: 0,
    dateLabel: "Hôm nay",
    categoryName: "Ăn uống",
    summary: "Ăn sáng phở bò",
  },
  {
    taskId: "T2",
    transactionType: "expense",
    amountVnd: 60_000,
    dateOffsetDays: -1,
    dateLabel: "Hôm qua",
    categoryName: "Di chuyển",
    summary: "Đổ xăng xe máy",
  },
  {
    taskId: "T3",
    transactionType: "expense",
    amountVnd: 125_000,
    dateOffsetDays: 0,
    dateLabel: "Hôm nay",
    categoryName: "Hóa đơn & Tiện ích",
    summary: "Đóng tiền nước sinh hoạt",
  },
  {
    taskId: "T4",
    transactionType: "expense",
    amountVnd: 250_000,
    dateOffsetDays: -2,
    dateLabel: "Hôm kia",
    categoryName: "Mua sắm",
    summary: "Mua áo sơ mi trên Shopee",
  },
  {
    taskId: "T5",
    transactionType: "income",
    amountVnd: 1_500_000,
    dateOffsetDays: 0,
    dateLabel: "Hôm nay",
    categoryName: "Lương & Trợ cấp",
    summary: "Nhận tiền làm thêm tuần này",
  },
];

export const STUDY_USER_ASSIGNMENTS: Record<StudyUserCode, StudyOrderGroup> = {
  "U-01": "AB",
  "U-02": "BA",
  "U-03": "AB",
  "U-04": "BA",
  "U-05": "AB",
  "U-06": "BA",
  "U-07": "AB",
  "U-08": "BA",
  "U-09": "AB",
  "U-10": "BA",
};

export function getMethodOrderForGroup(
  group: StudyOrderGroup
): [StudyMethod, StudyMethod] {
  return group === "AB" ? ["manual", "voice"] : ["voice", "manual"];
}

export interface SubmittedStudyTransaction {
  transactionType: "expense" | "income";
  amountVnd: number;
  categoryName: string;
  transactionDate: string | null;
}

export function evaluateTrialAccuracy(
  scenario: StudyScenario,
  submitted: SubmittedStudyTransaction,
  todayVn: string
): boolean {
  const expectedDate = addDaysToIsoDate(todayVn, scenario.dateOffsetDays);
  return (
    submitted.transactionType === scenario.transactionType &&
    submitted.amountVnd === scenario.amountVnd &&
    submitted.categoryName.trim().toLowerCase() ===
      scenario.categoryName.trim().toLowerCase() &&
    submitted.transactionDate === expectedDate
  );
}
