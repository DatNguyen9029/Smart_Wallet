/**
 * Cá nhân hóa cục bộ (M1) — chỉ lưu trên thiết bị, không gửi lên server,
 * không đụng schema DB hay RLS. Biệt danh được làm sạch trước khi lưu/đọc.
 */
export const LOCAL_PROFILE_STORAGE_KEY = "vtm.local-profile.v1";
export const LOCAL_PROFILE_CHANGE_EVENT = "vtm:local-profile-change";
export const DEFAULT_NICKNAME = "bạn";
export const MAX_NICKNAME_LENGTH = 24;

export interface LocalProfile {
  nickname: string;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function sanitizeNickname(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH);
}

export function readLocalProfile(): LocalProfile {
  const storage = getStorage();
  if (!storage) return { nickname: "" };
  try {
    const raw = storage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return { nickname: "" };
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as { nickname?: unknown }).nickname === "string"
    ) {
      return {
        nickname: sanitizeNickname((parsed as { nickname: string }).nickname),
      };
    }
  } catch {
    return { nickname: "" };
  }
  return { nickname: "" };
}

export function writeLocalProfile(nickname: string): void {
  const storage = getStorage();
  const next = sanitizeNickname(nickname);
  if (!storage) return;
  try {
    if (next) {
      storage.setItem(
        LOCAL_PROFILE_STORAGE_KEY,
        JSON.stringify({ v: 1, nickname: next })
      );
    } else {
      storage.removeItem(LOCAL_PROFILE_STORAGE_KEY);
    }
  } catch {
    return;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOCAL_PROFILE_CHANGE_EVENT));
  }
}

export function subscribeLocalProfile(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(LOCAL_PROFILE_CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(LOCAL_PROFILE_CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function getDisplayName(nickname: string): string {
  return sanitizeNickname(nickname) || DEFAULT_NICKNAME;
}

export function getInitialFromName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "B";
  const first = Array.from(trimmed)[0];
  return (first ?? "B").toLocaleUpperCase("vi-VN");
}

export function getVnHour(date = new Date()): number {
  const hourPart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    hour12: false,
  })
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;
  const hour = Number(hourPart ?? 0);
  return Number.isFinite(hour) ? hour % 24 : 0;
}

export function getGreetingForHour(hour: number): string {
  if (hour >= 5 && hour <= 10) return "Chào buổi sáng";
  if (hour >= 11 && hour <= 12) return "Chào buổi trưa";
  if (hour >= 13 && hour <= 17) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export function getGreetingForInstant(date = new Date()): string {
  return getGreetingForHour(getVnHour(date));
}

export interface VnDateHeading {
  weekday: string;
  day: string;
  month: string;
  year: string;
  /** YYYY-MM theo múi giờ Asia/Ho_Chi_Minh */
  monthKey: string;
  fullLabel: string;
}

export function getVnDateHeading(date = new Date()): VnDateHeading {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const weekdayRaw = lookup("weekday");
  const weekday = weekdayRaw
    ? weekdayRaw.charAt(0).toLocaleUpperCase("vi-VN") + weekdayRaw.slice(1)
    : "";
  const day = lookup("day");
  const month = lookup("month");
  const year = lookup("year");
  const monthNumber = Number(month);
  return {
    weekday,
    day,
    month,
    year,
    monthKey: `${year}-${String(monthNumber).padStart(2, "0")}`,
    fullLabel: weekday ? `${weekday}, ${day}/${month}/${year}` : `${day}/${month}/${year}`,
  };
}

export function formatMonthKeyLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  return `tháng ${Number(match[2])}/${match[1]}`;
}
