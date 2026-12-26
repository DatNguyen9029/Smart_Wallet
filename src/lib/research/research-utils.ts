import crypto from "node:crypto";

/**
 * Tiện ích giả danh hóa & quản lý mã rút lui cho cổng nghiên cứu `/research` (D-15, S-03).
 * - Không dùng họ tên, email hay SĐT.
 * - Mã rút lui chỉ lưu dạng băm SHA-256 trong `research.participants` và `research.withdrawal_requests`.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // loại 0/O/1/I tránh đọc nhầm

function randomChars(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function generateParticipantCode(): string {
  return `P-${randomChars(4)}`;
}

export function generateWithdrawalCode(): string {
  return `W-${randomChars(4)}-${randomChars(4)}`;
}

export function normalizeWithdrawalCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^W-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function hashWithdrawalCode(code: string): string {
  const normalized = code.trim().toUpperCase();
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

export interface ResearchPromptSentence {
  id: string;
  difficulty: "clear" | "natural" | "hard";
  text: string;
}

/**
 * Tập 10 câu pilot cố định rút từ tập Dev (4 rõ, 3 tự nhiên, 3 khó).
 * Tuyệt đối KHÔNG trả câu từ `data/sentence_bank_test.csv` ra endpoint công khai.
 */
export const DEV_PILOT_PROMPT_SET: ResearchPromptSentence[] = [
  { id: "DEV-001", difficulty: "clear", text: "Sáng nay tôi ăn phở bò hết bốn mươi lăm nghìn đồng" },
  { id: "DEV-002", difficulty: "clear", text: "Hôm nay tôi đổ xăng xe máy hết sáu mươi nghìn đồng" },
  { id: "DEV-003", difficulty: "clear", text: "Hôm qua tôi đóng tiền điện tháng này hết bốn trăm hai mươi nghìn đồng" },
  { id: "DEV-004", difficulty: "clear", text: "Tôi vừa mua một đôi giày thể thao giá năm trăm năm mươi nghìn đồng" },
  { id: "DEV-021", difficulty: "natural", text: "Trưa nay ăn cơm sườn với canh chua hết bốn lăm ngàn" },
  { id: "DEV-022", difficulty: "natural", text: "Hôm qua gọi Grab từ trường về nhà mất ba hai ngàn" },
  { id: "DEV-025", difficulty: "natural", text: "Sáng nay đi trà sữa Highlands tốn năm lăm ngàn" },
  { id: "DEV-036", difficulty: "hard", text: "Tối qua đi nhậu với tụi bạn chia tiền hết hai xị" },
  { id: "DEV-045", difficulty: "hard", text: "Sáng nay tôi ghé quán quen ăn bún bò với bạn thân" },
  { id: "DEV-046", difficulty: "hard", text: "Hôm qua tôi vừa đổ hai lít xăng ở cây xăng đầu đường" },
];
