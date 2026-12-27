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
  Wallet,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";

const NAV_ITEMS = [
  { href: "/app/voice", label: "Nói AI", icon: Mic },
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
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="t-press flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm shadow-teal-600/20">
              <Wallet className="h-4.5 w-4.5" strokeWidth={2.2} />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                Quản lý chi tiêu
              </span>
              <span className="text-sm font-bold text-slate-900">
                Ví Thông Minh
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                className="t-press inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Quản trị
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
        className="fixed right-0 bottom-0 left-0 z-20 border-t border-slate-200/85 bg-white/92 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        <ul className="mx-auto grid w-full max-w-lg grid-cols-5 px-1.5 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`t-press t-nav-pill flex flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold ${
                    active
                      ? "text-teal-700"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span
                    className={`t-nav-pill flex h-7 w-11 items-center justify-center rounded-full ${
                      active
                        ? "scale-105 bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/70"
                        : "bg-transparent"
                    }`}
                  >
                    <Icon
                      className="h-4.5 w-4.5"
                      strokeWidth={active ? 2.3 : 1.9}
                    />
                  </span>
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
