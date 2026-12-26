import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getServerAuthContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [params, auth] = await Promise.all([
    searchParams,
    getServerAuthContext(),
  ]);

  if (auth.authenticated) {
    const target =
      params.next && params.next.startsWith("/") && !params.next.startsWith("//")
        ? params.next
        : "/";
    redirect(target);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6">
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-wider text-teal-700 hover:underline"
          >
            ← Ví Thông Minh
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Đăng nhập</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sử dụng tài khoản email và mật khẩu đã tạo trên Supabase Auth.
          </p>
        </div>

        <LoginForm configured={auth.configured} nextPath={params.next} />
      </div>
    </main>
  );
}
