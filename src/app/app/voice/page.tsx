import { VoiceExpenseWorkbench } from "@/components/voice/VoiceExpenseWorkbench";
import { loadSortedUserCategories } from "@/lib/categories/server-categories";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function VoicePage() {
  const supabase = await createServerSupabaseClient();
  const categories = await loadSortedUserCategories(supabase);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-vermilion">
          Ghi chép
        </p>
        <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
          Hôm nay bạn ghi khoản gì?
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          Nói 3–7 giây hoặc gõ một câu — sổ điền bản nháp, bạn xem lại rồi xác
          nhận trước khi lưu.
        </p>
      </div>
      <VoiceExpenseWorkbench initialCategories={categories} />
    </div>
  );
}
