import { prisma } from "@/lib/db";
import { handler, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/authz";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { auditListQuerySchema } from "@/lib/validation/audit";
import { auditSelect, auditWhere } from "@/lib/services/audit-logs";

/** GET /api/admin/audit-logs — ADMIN only. Paginated, filterable by action, entity type and date. */
export const GET = handler(async (req: Request) => {
  await requireAdmin();
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const page = paginationSchema.parse(params);
  const where = auditWhere(auditListQuerySchema.parse(params));
  const [items, total, actions] = await Promise.all([
    prisma.auditLog.findMany({ where, select: auditSelect, orderBy: { createdAt: "desc" }, ...skipTake(page) }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" }, take: 100 }),
  ]);
  return ok(items, { meta: { ...pageMeta(page, total), actions: actions.map((a) => a.action) } });
});
