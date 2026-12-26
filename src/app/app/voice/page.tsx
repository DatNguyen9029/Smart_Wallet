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
        <h1 className="text-xl font-bold text-slate-900">
          Nhập giao dịch bằng AI
        </h1>
        <p className="text-xs text-slate-500">
          Ghi âm 3–7 giây hoặc nhập câu chữ — luôn xác nhận trước khi lưu.
        </p>
      </div>
      <VoiceExpenseWorkbench initialCategories={categories} />
    </div>
  );
}
