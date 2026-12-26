import { BudgetsManager } from "@/components/budgets/BudgetsManager";
import { loadSortedUserCategories } from "@/lib/categories/server-categories";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  const initialMonth = getTodayVnDate().slice(0, 7);
  const supabase = await createServerSupabaseClient();
  const expenseCategories = await loadSortedUserCategories(supabase, {
    type: "expense",
  });

  return (
    <BudgetsManager
      initialMonth={initialMonth}
      expenseCategories={expenseCategories}
    />
  );
}
