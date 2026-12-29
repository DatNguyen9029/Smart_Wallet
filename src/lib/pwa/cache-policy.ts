/**
 * Chính sách cache tĩnh cho Service Worker (INV-08).
 * - Chỉ cache app shell & tài nguyên tĩnh bất biến.
 * - TUYỆT ĐỐI KHÔNG cache API response, trang admin/auth, signed URL, token, audio.
 */

export const STATIC_SHELL_PATHS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
] as const;

const FORBIDDEN_PATH_PREFIXES = [
  "/api/",
  "/admin",
  "/login",
  "/auth",
  "/research",
  "/storage/v1/object/sign/",
] as const;

const CACHEABLE_PATH_PREFIXES = ["/_next/static/", "/icons/"] as const;

export interface CachePolicyInput {
  url: string;
  origin: string;
  method: string;
  contentType?: string | null;
}

export function isForbiddenUrl(urlString: string, appOrigin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(urlString, appOrigin);
  } catch {
    return true;
  }

  if (parsed.origin !== appOrigin) {
    return true;
  }

  if (parsed.searchParams.has("token") || parsed.searchParams.has("access_token")) {
    return true;
  }

  const pathname = parsed.pathname;
  return FORBIDDEN_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

export function shouldCacheRequest(input: CachePolicyInput): boolean {
  if (input.method.toUpperCase() !== "GET") {
    return false;
  }

  if (isForbiddenUrl(input.url, input.origin)) {
    return false;
  }

  if (input.contentType && input.contentType.toLowerCase().startsWith("audio/")) {
    return false;
  }

  const parsed = new URL(input.url, input.origin);
  const { pathname } = parsed;

  if ((STATIC_SHELL_PATHS as readonly string[]).includes(pathname)) {
    return true;
  }

  return CACHEABLE_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
