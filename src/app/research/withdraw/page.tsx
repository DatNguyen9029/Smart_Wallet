import Link from "next/link";
import { WithdrawForm } from "@/components/research/WithdrawForm";

export default function WithdrawPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md space-y-5 px-4 py-10">
      <header>
        <Link
          href="/research"
          className="text-[11px] font-semibold uppercase tracking-[0.18em] text-moss hover:underline"
        >
          ← Cổng nghiên cứu
        </Link>
        <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
          Rút &amp; xóa dữ liệu giọng nói
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Không cần cung cấp họ tên hay email — chỉ cần nhập Mã rút lui được cấp
          khi gửi bài.
        </p>
      </header>
      <WithdrawForm />
    </main>
  );
}
