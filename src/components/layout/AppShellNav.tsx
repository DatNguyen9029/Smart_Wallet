"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/auth/SignOutButton";

const NAV_ITEMS = [
  { href: "/app/voice", label: "Nói AI", icon: "Mic" },
  { href: "/app/transactions", label: "Giao dịch", icon: "List" },
  { href: "/app/budgets", label: "Ngân sách", icon: "Target" },
  { href: "/app/reports", label: "Báo cáo", icon: "Chart" },
  { href: "/app/categories", label: "Danh mục", icon: "Tag" },
] as const;

function NavGlyph({ kind, active }: { kind: string; active: boolean }) {
  const stroke = active ? "stroke-teal-700" : "stroke-slate-500";
  const cls = `h-5 w-5 ${stroke}`;
  if (kind === "Mic") {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" strokeWidth={2}>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path strokeLinecap="round" d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
      </svg>
    );
  }
  if (kind === "List") {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" strokeWidth={2}>
        <path strokeLinecap="round" d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
      </svg>
    );
  }
  if (kind === "Target") {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" strokeWidth={2}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "Chart") {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" strokeWidth={2}>
        <path strokeLinecap="round" d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />
      </svg>
    );
  }
  return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7a2 2 0 0 1 2-2h5l9 9-7 7-9-9V7Z" />
      <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
    </svg>
  );
}

interface AppShellNavProps {
  isAdmin: boolean;
  children: React.ReactNode;
}

export function AppShellNav({ isAdmin, children }: AppShellNavProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="flex flex-col">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
              Smart Wallet PWA
            </span>
            <span className="text-base font-bold text-slate-900">
              Ví Thông Minh
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                Admin
              </Link>
            )}
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 py-5">{children}</main>

      <nav
        aria-label="Điều hướng chính"
        className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur"
      >
        <ul className="mx-auto grid w-full max-w-lg grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${
                    active ? "text-teal-700" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <NavGlyph kind={item.icon} active={active} />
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
