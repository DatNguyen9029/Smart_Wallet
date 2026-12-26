import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";

export const dynamic = "force-dynamic";

export default function ReportsPage() {
  const initialMonth = getTodayVnDate().slice(0, 7);
  return <ReportsDashboard initialMonth={initialMonth} />;
}
