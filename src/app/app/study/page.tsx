import { UserStudyWorkbench } from "@/components/study/UserStudyWorkbench";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function StudyPage() {
  const todayVn = getTodayVnDate();
  const supabase = await createServerSupabaseClient();
  let categories: Array<{ id: string; name: string; type: "expense" | "income" }> =
    [];

  if (supabase) {
    const { data } = await supabase
      .from("categories")
      .select("id, name, type")
      .order("name", { ascending: true });
    categories = (data ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      type: c.type === "income" ? "income" : "expense",
    }));
  }

  return <UserStudyWorkbench todayVn={todayVn} categories={categories} />;
}
