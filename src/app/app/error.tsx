"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppError({ reset }: AppErrorProps) {
  return (
    <div className="paper-card mx-auto w-full p-6 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-vermilion">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h1 className="font-display text-xl font-semibold text-ink">
        Không thể hiển thị mục này
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Đã có sự cố tạm thời khi tải dữ liệu. Dữ liệu đã lưu của bạn vẫn an
        toàn.
      </p>
      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className="t-press inline-flex w-full items-center justify-center gap-2 rounded-xl bg-moss px-4 py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
        >
          <RotateCcw className="h-4 w-4" />
          Thử lại
        </button>
        <Link
          href="/app/voice"
          className="t-press inline-flex w-full items-center justify-center rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep hover:text-ink"
        >
          Về trang Ghi chép
        </Link>
      </div>
    </div>
  );
}
