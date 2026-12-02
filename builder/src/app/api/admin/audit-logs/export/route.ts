import { prisma } from "@/lib/db";
import { handler } from "@/lib/api";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";
import { auditListQuerySchema } from "@/lib/validation/audit";
import { auditSelect, auditWhere } from "@/lib/services/audit-logs";

/** GET /api/admin/audit-logs/export — ADMIN only. CSV with the same filters (max 10,000 rows). */
export const GET = handler(async (req: Request) => {
  const admin = await requireAdmin();
  const filters = auditListQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await prisma.auditLog.findMany({
    where: auditWhere(filters),
    select: auditSelect,
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
  });
  const csv = toCsv(
    ["When", "Actor phone", "Actor role", "Action", "Entity type", "Entity id", "IP", "User agent", "Details"],
    rows.map((r) => [r.createdAt, r.actor?.phone, r.actor?.role, r.action, r.entityType, r.entityId, r.ip, r.userAgent, r.metadata ? JSON.stringify(r.metadata) : ""]),
  );
  await audit({ actorId: admin.id, action: "audit_log.export", entityType: "AuditLog", metadata: { rows: rows.length, filters } }, req);
  return csvResponse(`xdosdev-audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
