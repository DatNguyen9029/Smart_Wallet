"use client";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-[#f6f0e4] text-[#1d1b18] antialiased">
        <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10 text-center">
          <div className="w-full rounded-2xl border border-[#ded3c1] bg-[#fffdf8] p-6 shadow-sm">
            <h1 className="text-xl font-semibold text-[#1d1b18]">
              Ứng dụng gặp sự cố ngoài ý muốn
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5b554b]">
              Vui lòng tải lại trang để tiếp tục. Nếu lỗi vẫn lặp lại, hãy kiểm
              tra kết nối mạng của bạn.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#264e3d] px-4 py-2.5 text-sm font-semibold text-[#f7f2e8] hover:bg-[#17382b]"
            >
              Tải lại trang
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
