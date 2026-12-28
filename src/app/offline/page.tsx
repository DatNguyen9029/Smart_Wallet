import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="paper-card w-full p-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-xl font-bold text-amber-700">
          !
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-vermilion">
          Ngoại tuyến
        </p>
        <h1 className="font-display mt-1 text-2xl font-semibold text-ink">
          Bạn đang ngoại tuyến
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Không có kết nối Internet nên tính năng nhận dạng giọng nói và trích
          xuất AI tạm thời không khả dụng. Bản nháp lưu cục bộ sẽ{" "}
          <strong>không tự động gửi hàng loạt</strong> khi mạng trở lại — bạn
          luôn chủ động xác nhận trước khi gửi.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-moss px-4 py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] transition hover:bg-moss-deep"
        >
          Thử kết nối lại
        </Link>
      </div>
    </main>
  );
}
