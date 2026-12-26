import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Wallet } from "lucide-react";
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
    <main className="t-page-enter mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-7">
        <div className="space-y-4">
          <Link
            href="/"
            className="t-press inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Trang chủ
          </Link>

          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm shadow-teal-600/25">
              <Wallet className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Đăng nhập Ví Thông Minh
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                Tài khoản email &amp; mật khẩu trên Supabase Auth.
              </p>
            </div>
          </div>
        </div>

        <LoginForm configured={auth.configured} nextPath={params.next} />
      </div>
    </main>
  );
}
