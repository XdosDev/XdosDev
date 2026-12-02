import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { z } from "zod";
import type { auditListQuerySchema } from "@/lib/validation/audit";

export const auditSelect = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  ip: true,
  userAgent: true,
  metadata: true,
  createdAt: true,
  actor: { select: { id: true, phone: true, role: true } },
} satisfies Prisma.AuditLogSelect;

export function auditWhere(q: z.infer<typeof auditListQuerySchema>): Prisma.AuditLogWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (q.from) createdAt.gte = new Date(`${q.from}T00:00:00.000Z`);
  if (q.to) createdAt.lt = new Date(new Date(`${q.to}T00:00:00.000Z`).getTime() + 86_400_000);
  return {
    ...(q.action ? { action: q.action } : {}),
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.from || q.to ? { createdAt } : {}),
  };
}
