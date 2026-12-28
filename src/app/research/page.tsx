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
            className="text-[11px] font-semibold uppercase tracking-[0.18em] text-moss hover:underline"
          >
            ← Ví Thông Minh
          </Link>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
            Thu thập dữ liệu giọng nói
          </h1>
        </div>
        <Link
          href="/research/withdraw"
          className="rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-paper-deep"
        >
          Rút dữ liệu
        </Link>
      </header>

      <ResearchPortal collectionEnabled={enabled} />
    </main>
  );
}
