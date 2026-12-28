import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { getServerAuthContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const auth = await getServerAuthContext();

  if (!auth.configured) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <div className="paper-card p-6">
          <h1 className="font-display text-xl font-semibold text-ink">
            Hệ thống quản trị chưa sẵn sàng
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Vui lòng quay lại sau hoặc liên hệ người quản trị hệ thống.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block text-sm font-semibold text-moss hover:underline"
          >
            ← Quay lại trang chủ
          </Link>
        </div>
      </main>
    );
  }

  if (!auth.authenticated) {
    redirect("/login?next=/admin");
  }

  if (!auth.isAdmin) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16 text-center">
        <div className="paper-card p-6">
          <h1 className="font-display text-xl font-semibold text-ink">
            Không có quyền truy cập trang quản trị
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Tài khoản hiện tại không được cấp quyền quản trị. Vui lòng sử dụng
            tài khoản có quyền truy cập trang quản trị.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-moss px-4 py-2 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
          >
            Về trang chủ
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-vermilion">
            Quản trị · PC
          </p>
          <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-ink">
            Quản trị Ví Thông Minh
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/app/voice"
            className="rounded-xl border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper-deep"
          >
            Ứng dụng (/app/voice)
          </Link>
          <Link
            href="/app/study"
            className="rounded-xl border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper-deep"
          >
            Khảo sát RQ3
          </Link>
          <Link
            href="/research"
            className="rounded-xl border border-line bg-card px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-paper-deep"
          >
            Cổng nghiên cứu
          </Link>
          <SignOutButton />
        </div>
      </header>

      <div className="paper-inset mb-5 rounded-2xl p-3.5 text-sm text-moss-deep">
        <strong>Nguyên tắc bảo vệ quyền riêng tư (INV-06, INV-07):</strong>{" "}
        Quản trị viên không mặc định xem được giao dịch cá nhân của người dùng
        cuối; bảng <code>ai_logs</code> không chứa audio, transcript hay PII.
      </div>

      <AdminConsole />
    </main>
  );
}
