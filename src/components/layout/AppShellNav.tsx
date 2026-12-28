"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ListOrdered,
  Mic,
  ShieldCheck,
  Tags,
  Target,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandMark } from "@/components/layout/BrandMark";

const NAV_ITEMS = [
  { href: "/app/voice", label: "Ghi chép", icon: Mic },
  { href: "/app/transactions", label: "Giao dịch", icon: ListOrdered },
  { href: "/app/budgets", label: "Ngân sách", icon: Target },
  { href: "/app/reports", label: "Báo cáo", icon: BarChart3 },
  { href: "/app/categories", label: "Danh mục", icon: Tags },
] as const;

interface AppShellNavProps {
  isAdmin: boolean;
  children: React.ReactNode;
}

export function AppShellNav({ isAdmin, children }: AppShellNavProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen pb-24">
      <header className="sticky top-0 z-20 border-b border-line/90 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2 px-4 py-2.5">
          <BrandMark size="sm" />
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                aria-label="Trang quản trị"
                className="t-press inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1.5 text-xs font-semibold text-moss hover:border-moss/40 hover:bg-paper-deep"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden min-[380px]:inline">Quản trị</span>
              </Link>
            )}
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 py-5">
        <div key={pathname} className="t-page-enter">
          {children}
        </div>
      </main>

      <nav
        aria-label="Điều hướng chính"
        className="fixed right-0 bottom-0 left-0 z-20 border-t border-line/90 bg-card/95 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        <ul className="mx-auto grid w-full max-w-lg grid-cols-5 px-2 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`t-press relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold ${
                    active
                      ? "text-moss"
                      : "text-ink-soft hover:bg-paper-deep/60 hover:text-ink"
                  }`}
                >
                  <Icon
                    className="h-[1.15rem] w-[1.15rem]"
                    strokeWidth={active ? 2.3 : 1.8}
                  />
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 h-[2px] rounded-full bg-vermilion transition-all duration-200 ${
                      active ? "w-5 opacity-100" : "w-0 opacity-0"
                    }`}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
