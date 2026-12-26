import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-xl font-bold text-amber-700">
          !
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Bạn đang ngoại tuyến
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Không có kết nối Internet nên tính năng nhận dạng giọng nói và trích
          xuất AI tạm thời không khả dụng. Bản nháp lưu cục bộ sẽ{" "}
          <strong>không tự động gửi hàng loạt</strong> khi mạng trở lại — bạn
          luôn chủ động xác nhận trước khi gửi.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Thử kết nối lại
        </Link>
      </div>
    </main>
  );
}
