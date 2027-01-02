/**
 * Bộ giới hạn tần suất (sliding window) chạy trong bộ nhớ — 0 VNĐ, không dùng Redis (D-05, D-12).
 * Dùng để bảo vệ hạn mức miễn phí Cloudflare Workers AI trước tình huống bấm đúp hoặc lặp lỗi.
 * Tự động dọn các khóa hết hạn và giới hạn tối đa MAX_TRACKED_KEYS để tránh rò rỉ bộ nhớ.
 */

export const MAX_TRACKED_KEYS = 1000;

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const requestStore = new Map<string, number[]>();

function pruneStore(now: number, windowMs: number): void {
  for (const [key, timestamps] of requestStore.entries()) {
    const cutoff = now - windowMs;
    const recent = timestamps.filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      requestStore.delete(key);
    } else if (recent.length !== timestamps.length) {
      requestStore.set(key, recent);
    }
  }

  while (requestStore.size >= MAX_TRACKED_KEYS) {
    const oldestKey = requestStore.keys().next().value;
    if (oldestKey === undefined) break;
    requestStore.delete(oldestKey);
  }
}

export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const now = options.nowMs ?? Date.now();
  const cutoff = now - options.windowMs;
  const existing = requestStore.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= options.limit) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - now) / 1000)
    );
    requestStore.set(key, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  if (!requestStore.has(key) && requestStore.size >= MAX_TRACKED_KEYS) {
    pruneStore(now, options.windowMs);
  }

  active.push(now);
  requestStore.set(key, active);

  return {
    allowed: true,
    remaining: Math.max(0, options.limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  requestStore.clear();
}
