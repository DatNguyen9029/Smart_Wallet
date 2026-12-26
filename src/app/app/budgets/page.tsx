import { BudgetsManager } from "@/components/budgets/BudgetsManager";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  const initialMonth = getTodayVnDate().slice(0, 7);
  const supabase = await createServerSupabaseClient();

  let expenseCategories: Array<{ id: string; name: string }> = [];
  if (supabase) {
    const { data } = await supabase
      .from("categories")
      .select("id, name")
      .eq("type", "expense")
      .order("name", { ascending: true });
    expenseCategories = (data ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
    }));
  }

  return (
    <BudgetsManager
      initialMonth={initialMonth}
      expenseCategories={expenseCategories}
    />
  );
}
