"use client";

import { useState, useSyncExternalStore } from "react";

function emptySubscribe() {
  return () => {};
}

function getShouldShowIosHint() {
  if (typeof window === "undefined") {
    return false;
  }
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari =
    /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  return isIos && isSafari && !isStandalone;
}

export function IosInstallHint() {
  const [dismissed, setDismissed] = useState(false);
  const shouldShow = useSyncExternalStore(
    emptySubscribe,
    getShouldShowIosHint,
    () => false
  );

  if (!shouldShow || dismissed) {
    return null;
  }

  return (
    <aside className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Cài đặt lên Màn hình chính (iOS Safari)</p>
          <p className="mt-1 text-teal-800">
            Nhấn nút <strong>Chia sẻ</strong> trên Safari, sau đó chọn{" "}
            <strong>Thêm vào Màn hình chính</strong> để mở như ứng dụng độc lập.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100"
          aria-label="Đóng hướng dẫn"
        >
          Đóng
        </button>
      </div>
    </aside>
  );
}
