"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RootError({ reset }: ErrorPageProps) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="paper-card w-full p-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-vermilion">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-ink">
          Có lỗi xảy ra
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Trang này tạm thời gặp sự cố. Bạn hãy thử tải lại hoặc quay về trang
          chủ để tiếp tục sử dụng sổ chi tiêu.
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
            href="/"
            className="t-press inline-flex w-full items-center justify-center rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    </main>
  );
}
