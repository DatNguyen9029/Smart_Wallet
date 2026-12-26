import { createSuccessResponse } from "@/lib/api/errors";
import { getConfigStatus } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return createSuccessResponse({
    service: "smart-wallet",
    timestamp: new Date().toISOString(),
    config: getConfigStatus(),
  });
}
