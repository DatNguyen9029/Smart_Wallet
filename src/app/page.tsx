import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  ListOrdered,
  ShieldCheck,
  Tags,
  Target,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { HomeGreeting } from "@/components/home/HomeGreeting";
import { TodayLedgerCard } from "@/components/home/TodayLedgerCard";
import { BrandMark } from "@/components/layout/BrandMark";
import { IosInstallHint } from "@/components/pwa/IosInstallHint";
import {
  getGreetingForInstant,
  getVnDateHeading,
} from "@/lib/personalization/local-profile";
import { getServerAuthContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const LEDGER_INDEX = [
  {
    href: "/app/transactions",
    number: "01",
    title: "Giao dịch",
    description: "Xem, lọc, thêm, sửa hoặc xóa khoản đã ghi.",
    icon: ListOrdered,
  },
  {
    href: "/app/budgets",
    number: "02",
    title: "Ngân sách",
    description: "Hạn mức theo danh mục, nhắc ở mốc 80% và 100%.",
    icon: Target,
  },
  {
    href: "/app/reports",
    number: "03",
    title: "Báo cáo",
    description: "Biểu đồ tháng và xuất file CSV khi cần.",
    icon: BarChart3,
  },
  {
    href: "/app/categories",
    number: "04",
    title: "Danh mục & quy tắc",
    description: "Sắp xếp danh mục và cách phân loại tự động.",
    icon: Tags,
  },
] as const;

export default async function HomePage() {
  const auth = await getServerAuthContext();
  const now = new Date();
  const dateHeading = getVnDateHeading(now);
  const greeting = getGreetingForInstant(now);

  return (
    <main className="t-page-enter mx-auto flex min-h-screen w-full max-w-lg flex-col gap-5 px-4 py-6 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <BrandMark />
        {auth.authenticated ? (
          <SignOutButton />
        ) : (
          <Link
            id="btn-home-login-header"
            href="/login"
            className="t-press rounded-xl border border-moss/25 bg-card px-3.5 py-2 text-sm font-semibold text-moss hover:border-moss/50 hover:bg-paper-deep"
          >
            Đăng nhập
          </Link>
        )}
      </header>

      <IosInstallHint />

      {!auth.authenticated ? (
        <>
          <section className="paper-card t-fade-up t-stagger-1 relative overflow-hidden p-6">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full border border-ochre/30"
            />
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-vermilion">
              Sổ tay chi tiêu
            </p>
            <h1 className="font-display mt-3 text-[2.6rem] leading-[1.05] font-medium tracking-tight text-ink">
              Tiền đi đâu,
              <br />
              <span className="ink-underline">sổ ghi lại.</span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              Nói một câu như “Sáng nay ăn phở bốn lăm ngàn”. Sổ nghe, điền sẵn
              một phiếu nháp; bạn xem lại rồi mới ghi.
            </p>

            <div className="paper-inset mt-5 rounded-2xl p-4">
              <p className="font-display text-base leading-relaxed text-ink italic">
                “Sáng nay ăn phở bốn lăm ngàn”
              </p>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed border-line pt-3 text-xs">
                <span className="font-semibold text-ink">
                  Ăn uống · Hôm nay
                </span>
                <span className="font-display text-lg font-semibold tabular-nums text-vermilion">
                  45.000 đ
                </span>
              </div>
            </div>

            <Link
              id="btn-home-login-cta"
              href="/login"
              className="t-press mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-moss px-4 py-3 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep"
            >
              Mở sổ của bạn
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-soft">
              AI nghe và điền bản nháp — bạn luôn xác nhận trước khi lưu.
            </p>
          </section>

          <section className="t-fade-up t-stagger-2 grid grid-cols-3 gap-2 text-center text-[11px] leading-snug text-ink-soft">
            <div className="paper-card px-2 py-3">
              <p className="font-display text-lg font-semibold text-moss">
                3–7s
              </p>
              <p className="mt-0.5">nói một câu</p>
            </div>
            <div className="paper-card px-2 py-3">
              <p className="font-display text-lg font-semibold text-moss">
                Gõ chữ
              </p>
              <p className="mt-0.5">khi micro lỗi</p>
            </div>
            <div className="paper-card px-2 py-3">
              <p className="font-display text-lg font-semibold text-moss">
                CSV
              </p>
              <p className="mt-0.5">xuất khi cần</p>
            </div>
          </section>
        </>
      ) : (
        <>
          <HomeGreeting
            greeting={greeting}
            dateLabel={dateHeading.fullLabel}
          />

          <TodayLedgerCard monthKey={dateHeading.monthKey} />

          <section className="t-fade-up t-stagger-2">
            <div className="flex items-end justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                Mục lục sổ
              </h2>
              <span className="text-[11px] text-ink-soft">
                Chọn trang để mở
              </span>
            </div>
            <ol className="paper-card mt-2 divide-y divide-line/80 overflow-hidden">
              {LEDGER_INDEX.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="t-press group flex items-center gap-3 px-4 py-3.5 hover:bg-paper-deep/60"
                    >
                      <span className="font-display w-6 shrink-0 text-sm font-semibold tabular-nums text-amber-700">
                        {item.number}
                      </span>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper-deep/70 text-moss">
                        <Icon className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">
                          {item.title}
                        </span>
                        <span className="block text-xs leading-snug text-ink-soft">
                          {item.description}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-soft transition group-hover:translate-x-0.5 group-hover:text-moss" />
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          {auth.isAdmin && (
            <Link
              href="/admin"
              className="t-press t-fade-up t-stagger-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-moss/30 bg-card px-4 py-2.5 text-sm font-semibold text-moss hover:border-moss/50 hover:bg-paper-deep"
            >
              <ShieldCheck className="h-4 w-4" />
              Trang quản trị
            </Link>
          )}

          <footer className="mt-auto flex items-center justify-between gap-2 px-1 pb-1 text-[11px] text-ink-soft">
            <span className="truncate">
              Sổ của {auth.email ?? auth.userId}
            </span>
            <span className="shrink-0 rounded-full border border-line bg-card px-2 py-0.5 font-semibold">
              {auth.isAdmin ? "Quản trị" : "Cá nhân"}
            </span>
          </footer>
        </>
      )}
    </main>
  );
}
