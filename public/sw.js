/*
 * Service Worker tối giản cho Ví Thông Minh (Smart Wallet) — INV-08.
 * - CHỈ cache app shell tĩnh (/offline, manifest, icons, /_next/static/*).
 * - TUYỆT ĐỐI KHÔNG cache /api/*, /admin*, /login*, /auth*, /research*, signed URL, audio hoặc dữ liệu người dùng.
 * - KHÔNG tự động gửi lại request khi mạng trở lại.
 */

const CACHE_NAME = "smart-wallet-shell-v3";
const STATIC_SHELL_PATHS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

const FORBIDDEN_PATH_PREFIXES = [
  "/api/",
  "/admin",
  "/login",
  "/auth",
  "/research",
  "/storage/v1/object/sign/",
];

const CACHEABLE_PATH_PREFIXES = ["/_next/static/", "/icons/"];

function isForbidden(url) {
  if (url.origin !== self.location.origin) {
    return true;
  }
  if (url.searchParams.has("token") || url.searchParams.has("access_token")) {
    return true;
  }
  return FORBIDDEN_PATH_PREFIXES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(prefix)
  );
}

function isCacheableStatic(url) {
  if (STATIC_SHELL_PATHS.includes(url.pathname)) {
    return true;
  }
  return CACHEABLE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_SHELL_PATHS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (isForbidden(url)) {
    return;
  }

  // Điều hướng trang: ưu tiên mạng, mất mạng thì hiển thị /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const offlinePage = await caches.match("/offline");
        return (
          offlinePage ||
          new Response("Đang ngoại tuyến. Vui lòng kiểm tra kết nối mạng.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      })
    );
    return;
  }

  if (!isCacheableStatic(url)) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((response) => {
        const contentType = response.headers.get("content-type") || "";
        if (
          response.ok &&
          response.type === "basic" &&
          !contentType.toLowerCase().startsWith("audio/")
        ) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
