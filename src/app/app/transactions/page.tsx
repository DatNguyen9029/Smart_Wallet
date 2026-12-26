import { TransactionsManager } from "@/components/transactions/TransactionsManager";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const todayVn = getTodayVnDate();
  const initialMonth = todayVn.slice(0, 7);
  const supabase = await createServerSupabaseClient();

  let categories: Array<{
    id: string;
    name: string;
    type: "expense" | "income";
  }> = [];

  if (supabase) {
    const { data } = await supabase
      .from("categories")
      .select("id, name, type")
      .order("type", { ascending: true })
      .order("name", { ascending: true });
    categories = (data ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      type: c.type === "income" ? "income" : "expense",
    }));
  }

  return (
    <TransactionsManager
      initialMonth={initialMonth}
      todayVn={todayVn}
      categories={categories}
    />
  );
}
