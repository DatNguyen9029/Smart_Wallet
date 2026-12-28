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
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
          Hôm nay bạn ghi khoản gì?
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          Nói một câu 3–7 giây về khoản bạn vừa chi hoặc nhận.
        </p>
      </div>
      <VoiceExpenseWorkbench initialCategories={categories} />
    </div>
  );
}
