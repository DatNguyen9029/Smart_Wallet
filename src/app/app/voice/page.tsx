import { VoiceExpenseWorkbench } from "@/components/voice/VoiceExpenseWorkbench";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function VoicePage() {
  const supabase = await createServerSupabaseClient();
  let categories: Array<{
    id: string;
    name: string;
    type: "expense" | "income";
    is_default: boolean;
  }> = [];

  if (supabase) {
    const { data } = await supabase
      .from("categories")
      .select("id, name, type, is_default")
      .order("type", { ascending: true })
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });
    categories = (data ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      type: c.type === "income" ? "income" : "expense",
      is_default: Boolean(c.is_default),
    }));
  }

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
