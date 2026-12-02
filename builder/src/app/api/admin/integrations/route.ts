import { handler, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/authz";
import { checkIntegrations } from "@/lib/services/integrations";

/** GET /api/admin/integrations — ADMIN only. Read-only key checks; never returns key values. */
export const GET = handler(async () => {
  await requireAdmin();
  return ok(await checkIntegrations());
});
