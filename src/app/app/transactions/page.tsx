import { TransactionsManager } from "@/components/transactions/TransactionsManager";
import { loadSortedUserCategories } from "@/lib/categories/server-categories";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const todayVn = getTodayVnDate();
  const initialMonth = todayVn.slice(0, 7);
  const supabase = await createServerSupabaseClient();
  const categories = await loadSortedUserCategories(supabase);

  return (
    <TransactionsManager
      initialMonth={initialMonth}
      todayVn={todayVn}
      categories={categories}
    />
  );
}
