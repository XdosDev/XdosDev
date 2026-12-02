import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { clientIp, userAgent } from "./api";

type Tx = Prisma.TransactionClient | typeof prisma;

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
};

/** Records who did what, to which entity, when and from which IP. */
export async function audit(entry: AuditEntry, req: Request, tx: Tx = prisma) {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata,
      ip: clientIp(req),
      userAgent: userAgent(req),
    },
  });
}
