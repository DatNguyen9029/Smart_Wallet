import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="paper-card w-full p-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-paper-deep text-moss">
          <Compass className="h-5 w-5" />
        </div>
        <p className="text-xs font-semibold tracking-widest text-ink-soft uppercase">
          404
        </p>
        <h1 className="font-display mt-1 text-2xl font-semibold text-ink">
          Không tìm thấy trang này
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/app/voice"
            className="t-press inline-flex w-full items-center justify-center rounded-xl bg-moss px-4 py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
          >
            Mở trang Ghi chép
          </Link>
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
