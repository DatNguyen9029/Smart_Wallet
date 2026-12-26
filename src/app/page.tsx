import Link from "next/link";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { IosInstallHint } from "@/components/pwa/IosInstallHint";
import { getConfigStatus } from "@/lib/env";
import { getServerAuthContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function StatusDot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
      <span className="text-slate-700">{label}</span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          ok
            ? "bg-emerald-100 text-emerald-800"
            : "bg-amber-100 text-amber-800"
        }`}
      >
        {ok ? "Đã cấu hình" : "Chờ .env.local"}
      </span>
    </li>
  );
}

export default async function HomePage() {
  const [config, auth] = await Promise.all([
    Promise.resolve(getConfigStatus()),
    getServerAuthContext(),
  ]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-5 px-4 py-6 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Smart Wallet PWA
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Ví Thông Minh</h1>
        </div>
        {auth.authenticated ? (
          <SignOutButton />
        ) : (
          <Link
            href="/login"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
          >
            Đăng nhập
          </Link>
        )}
      </header>

      <IosInstallHint />

      {!auth.authenticated ? (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Nền tảng đã sẵn sàng cho Gate 1
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Ứng dụng quản lý chi tiêu cá nhân bằng giọng nói tiếng Việt. AI chỉ
            tạo <strong>bản nháp</strong> để bạn kiểm tra, chỉnh sửa và xác nhận
            trước khi lưu dữ liệu.
          </p>
          <div className="pt-1">
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
            >
              Đăng nhập bằng Email &amp; Mật khẩu
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">Đã đăng nhập</p>
              <p className="text-sm font-semibold text-slate-900">
                {auth.email ?? auth.userId}
              </p>
            </div>
            <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-800">
              {auth.isAdmin ? "Admin" : "Người dùng"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/app/voice"
              className="col-span-2 flex items-center justify-between rounded-xl bg-teal-700 p-4 text-white shadow-sm transition hover:bg-teal-800"
            >
              <div>
                <p className="text-base font-bold">Nhập giao dịch bằng giọng nói AI</p>
                <p className="mt-0.5 text-xs text-teal-100">
                  Whisper v3 Turbo + Llama 3.3 70B · Xác nhận trước khi lưu
                </p>
              </div>
              <span className="text-xl font-bold">→</span>
            </Link>
            <Link
              href="/app/transactions"
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-teal-300 hover:bg-teal-50"
            >
              <p className="text-sm font-semibold text-slate-900">Giao dịch</p>
              <p className="mt-0.5 text-xs text-slate-500">Xem, lọc, thêm, sửa, xóa</p>
            </Link>
            <Link
              href="/app/budgets"
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-teal-300 hover:bg-teal-50"
            >
              <p className="text-sm font-semibold text-slate-900">Ngân sách</p>
              <p className="mt-0.5 text-xs text-slate-500">Cảnh báo 80% / 100%</p>
            </Link>
            <Link
              href="/app/reports"
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-teal-300 hover:bg-teal-50"
            >
              <p className="text-sm font-semibold text-slate-900">Báo cáo &amp; CSV</p>
              <p className="mt-0.5 text-xs text-slate-500">Biểu đồ &amp; UTF-8 BOM</p>
            </Link>
            <Link
              href="/app/categories"
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-teal-300 hover:bg-teal-50"
            >
              <p className="text-sm font-semibold text-slate-900">Danh mục &amp; Map</p>
              <p className="mt-0.5 text-xs text-slate-500">Quy tắc AI cá nhân</p>
            </Link>
          </div>

          {auth.isAdmin && (
            <Link
              href="/admin"
              className="inline-flex w-full items-center justify-center rounded-xl border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-50"
            >
              Mở trang Quản trị PC (/admin)
            </Link>
          )}
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-800">
          Trạng thái kết nối dịch vụ (0 VNĐ/tháng)
        </h2>
        <ul className="space-y-2">
          <StatusDot ok={config.supabaseConfigured} label="Supabase Auth & DB" />
          <StatusDot
            ok={config.supabaseAdminConfigured}
            label="Supabase Service Role (Server)"
          />
          <StatusDot
            ok={config.cloudflareConfigured}
            label="Cloudflare Workers AI Free"
          />
        </ul>
      </section>

      <footer className="mt-auto pt-4 text-center text-xs text-slate-500">
        Ví Thông Minh · PWA Shell (Phase 0B) · iOS cần xác minh trên máy thật
      </footer>
    </main>
  );
}
