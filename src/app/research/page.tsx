import Link from "next/link";
import { ResearchPortal } from "@/components/research/ResearchPortal";
import { isResearchCollectionEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function ResearchPage() {
  const enabled = isResearchCollectionEnabled();

  return (
    <main className="mx-auto min-h-screen w-full max-w-lg space-y-5 px-4 py-8">
      <header className="flex items-center justify-between">
        <div>
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-wider text-teal-700 hover:underline"
          >
            ← Ví Thông Minh
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Thu thập dữ liệu giọng nói
          </h1>
        </div>
        <Link
          href="/research/withdraw"
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Rút dữ liệu
        </Link>
      </header>

      <ResearchPortal collectionEnabled={enabled} />
    </main>
  );
}
