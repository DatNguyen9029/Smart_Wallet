/**
 * Bộ chỉ số đánh giá AI & thống kê mô tả cho Luận văn (TEST_PLAN.md §5.3, ANNOTATION_GUIDELINES.md §4).
 * - WER trên âm tiết tiếng Việt và CER trên ký tự: KHÔNG quy đổi số bằng chữ thành chữ số.
 * - Macro-F1, Confusion Matrix, Clarification metrics và Descriptive stats (mean, sd, median, p95).
 */

export function normalizeVietnameseForWer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:"'"""''()[\]{}\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshteinDistance<T>(a: T[], b: T[]): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export function computeWer(reference: string, hypothesis: string): number {
  const refTokens = normalizeVietnameseForWer(reference)
    .split(" ")
    .filter(Boolean);
  const hypTokens = normalizeVietnameseForWer(hypothesis)
    .split(" ")
    .filter(Boolean);
  if (refTokens.length === 0) return hypTokens.length === 0 ? 0 : 1;
  return levenshteinDistance(refTokens, hypTokens) / refTokens.length;
}

export function computeCer(reference: string, hypothesis: string): number {
  const refChars = Array.from(normalizeVietnameseForWer(reference));
  const hypChars = Array.from(normalizeVietnameseForWer(hypothesis));
  if (refChars.length === 0) return hypChars.length === 0 ? 0 : 1;
  return levenshteinDistance(refChars, hypChars) / refChars.length;
}

export interface ClassF1Metrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface MacroF1Result {
  macroF1: number;
  perClass: Record<string, ClassF1Metrics>;
  confusionMatrix: Record<string, Record<string, number>>;
}

export function computeMacroF1(
  pairs: Array<{ truth: string; pred: string }>
): MacroF1Result {
  const labels = new Set<string>();
  const truthLabels = new Set<string>();
  const confusionMatrix: Record<string, Record<string, number>> = {};

  for (const { truth, pred } of pairs) {
    labels.add(truth);
    labels.add(pred);
    truthLabels.add(truth);
    if (!confusionMatrix[truth]) confusionMatrix[truth] = {};
    confusionMatrix[truth][pred] = (confusionMatrix[truth][pred] ?? 0) + 1;
  }

  const perClass: Record<string, ClassF1Metrics> = {};
  let sumF1 = 0;
  let countedClasses = 0;

  for (const label of truthLabels) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const { truth, pred } of pairs) {
      if (truth === label && pred === label) tp += 1;
      else if (truth !== label && pred === label) fp += 1;
      else if (truth === label && pred !== label) fn += 1;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 =
      precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : 0;
    perClass[label] = { precision, recall, f1, support: tp + fn };
    sumF1 += f1;
    countedClasses += 1;
  }

  return {
    macroF1: countedClasses > 0 ? sumF1 / countedClasses : 0,
    perClass,
    confusionMatrix,
  };
}

export function computeClarificationMetrics(
  pairs: Array<{ truthAction: string; predAction: string }>
) {
  let clarifyTruthCount = 0;
  let safeClarificationCount = 0;
  let falseExtractionCount = 0;
  let falseClarificationCount = 0;

  for (const { truthAction, predAction } of pairs) {
    if (truthAction === "clarify") {
      clarifyTruthCount += 1;
      if (predAction === "clarify") safeClarificationCount += 1;
      else if (predAction === "extract") falseExtractionCount += 1;
    } else if (truthAction === "extract" && predAction === "clarify") {
      falseClarificationCount += 1;
    }
  }

  return {
    clarifyTruthCount,
    safeClarificationCount,
    safeClarificationRate:
      clarifyTruthCount > 0 ? safeClarificationCount / clarifyTruthCount : 0,
    falseExtractionCount,
    falseClarificationCount,
  };
}

export interface DescriptiveStats {
  count: number;
  mean: number;
  sd: number;
  median: number;
  p95: number;
  min: number;
  max: number;
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  if (values.length === 0) {
    return { count: 0, mean: 0, sd: 0, median: 0, p95: 0, min: 0, max: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / count;
  const variance =
    sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const mid = Math.floor(count / 2);
  const median =
    count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const p95Idx = Math.min(count - 1, Math.ceil(0.95 * count) - 1);

  return {
    count,
    mean,
    sd: Math.sqrt(variance),
    median,
    p95: sorted[p95Idx],
    min: sorted[0],
    max: sorted[count - 1],
  };
}
