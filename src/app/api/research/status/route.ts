import { createSuccessResponse } from "@/lib/api/errors";
import { isResearchCollectionEnabled } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const enabled = isResearchCollectionEnabled();
  return createSuccessResponse({
    enabled,
    reason: enabled
      ? "Cổng thu thập dữ liệu nghiên cứu đang mở."
      : "Cổng thu thập đang tạm khóa (chờ GVHD xác nhận S-03, S-04 trước khi mở thu thập chính thức).",
  });
}
