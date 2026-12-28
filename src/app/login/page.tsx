import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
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
      <div className="paper-card space-y-5 p-6 sm:p-7">
        <div className="space-y-4">
          <Link
            href="/"
            className="t-press inline-flex items-center gap-1.5 text-xs font-semibold text-moss hover:text-moss-deep"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Trang chủ
          </Link>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-vermilion">
              Mở sổ của bạn
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
              Đăng nhập Ví Thông Minh
            </h1>
            <p className="text-xs leading-relaxed text-ink-soft">
              Dùng email và mật khẩu của tài khoản bạn đã tạo để tiếp tục ghi
              sổ chi tiêu cá nhân.
            </p>
          </div>
        </div>

        <LoginForm configured={auth.configured} nextPath={params.next} />
      </div>
    </main>
  );
}
