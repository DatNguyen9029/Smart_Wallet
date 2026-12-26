import Link from "next/link";
import { WithdrawForm } from "@/components/research/WithdrawForm";

export default function WithdrawPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md space-y-5 px-4 py-10">
      <header>
        <Link
          href="/research"
          className="text-xs font-semibold uppercase tracking-wider text-teal-700 hover:underline"
        >
          ← Cổng nghiên cứu
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Rút &amp; xóa dữ liệu giọng nói
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Không cần cung cấp họ tên hay email — chỉ cần nhập Mã rút lui được cấp
          khi gửi bài.
        </p>
      </header>
      <WithdrawForm />
    </main>
  );
}
