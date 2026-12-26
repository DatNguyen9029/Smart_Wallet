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
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6">
          <h1 className="text-xl font-bold text-amber-900">
            Chưa cấu hình Supabase
          </h1>
          <p className="mt-2 text-sm text-amber-800">
            Cần điền biến môi trường Supabase trong <code>.env.local</code> trước
            khi sử dụng trang Quản trị.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block text-sm font-semibold text-teal-800 hover:underline"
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
        <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-red-700">403 FORBIDDEN</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            Không có quyền truy cập trang quản trị
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Tài khoản hiện tại không có vai trò <code>admin</code> trong bảng{" "}
            <code>public.user_roles</code>.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Về trang chủ
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Admin Console · PC Only
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            Quản trị Ví Thông Minh
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/app/voice"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Ứng dụng (/app/voice)
          </Link>
          <Link
            href="/app/study"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Khảo sát RQ3
          </Link>
          <Link
            href="/research"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Cổng nghiên cứu
          </Link>
          <SignOutButton />
        </div>
      </header>

      <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-sm text-teal-900">
        <strong>Nguyên tắc bảo vệ quyền riêng tư (INV-06, INV-07):</strong>{" "}
        Quản trị viên không mặc định xem được giao dịch cá nhân của người dùng
        cuối; bảng <code>ai_logs</code> không chứa audio, transcript hay PII.
      </div>

      <AdminConsole />
    </main>
  );
}
