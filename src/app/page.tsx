import Link from "next/link";
import {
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
    title: "Giao dịch",
    description: "Xem, lọc, thêm, sửa hoặc xóa khoản đã ghi.",
    icon: ListOrdered,
  },
  {
    href: "/app/budgets",
    title: "Ngân sách",
    description: "Hạn mức theo danh mục, nhắc ở mốc 80% và 100%.",
    icon: Target,
  },
  {
    href: "/app/reports",
    title: "Báo cáo",
    description: "Biểu đồ tháng và xuất file CSV khi cần.",
    icon: BarChart3,
  },
  {
    href: "/app/categories",
    title: "Danh mục và quy tắc",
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
          <section className="paper-card paper-margin py-6 pr-5 pl-11 sm:pr-7 sm:pl-14">
            <h1 className="font-display text-[2.45rem] leading-[1.06] font-medium tracking-tight text-ink sm:text-[2.7rem]">
              Tiền đi đâu,
              <br />
              sổ ghi lại.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              Nói một câu như “Sáng nay ăn phở bốn lăm ngàn”. Sổ nghe, điền sẵn
              một phiếu nháp; bạn xem lại rồi mới ghi.
            </p>

            <div className="paper-inset mt-5 rounded-xl p-4">
              <p className="font-display text-base leading-relaxed text-ink italic">
                “Sáng nay ăn phở bốn lăm ngàn”
              </p>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed border-line pt-3 text-xs">
                <span className="font-semibold text-ink">
                  Ăn uống, hôm nay
                </span>
                <span className="font-display text-lg font-semibold tabular-nums text-vermilion">
                  45.000 đ
                </span>
              </div>
            </div>

            <Link
              id="btn-home-login-cta"
              href="/login"
              className="t-press mt-5 inline-flex w-full items-center justify-center rounded-xl bg-moss px-4 py-3 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep"
            >
              Mở sổ của bạn
            </Link>
            <p className="mt-3 text-xs leading-relaxed text-ink-soft">
              AI nghe và điền bản nháp, bạn luôn xác nhận trước khi lưu.
            </p>
          </section>

          <p className="px-1 text-xs leading-relaxed text-ink-soft">
            Nói một câu trong 3–7 giây, gõ chữ khi micro lỗi, hoặc xuất CSV khi
            cần.
          </p>
        </>
      ) : (
        <>
          <HomeGreeting
            greeting={greeting}
            dateLabel={dateHeading.fullLabel}
          />

          <TodayLedgerCard monthKey={dateHeading.monthKey} />

          <section className="space-y-2.5">
            <h2 className="font-display px-1 text-xl font-semibold text-ink">
              Mục lục sổ
            </h2>
            <ul className="paper-card divide-y divide-line/80 overflow-hidden">
              {LEDGER_INDEX.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="t-press flex items-center gap-3 px-4 py-3.5 hover:bg-paper-deep/60"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper-deep/70 text-moss">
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
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {auth.isAdmin && (
            <Link
              href="/admin"
              className="t-press inline-flex w-full items-center justify-center gap-2 rounded-xl border border-moss/30 bg-card px-4 py-2.5 text-sm font-semibold text-moss hover:border-moss/50 hover:bg-paper-deep"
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
