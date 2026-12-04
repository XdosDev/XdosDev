import { prisma } from "@/lib/db";
import { handler, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";
import { getAccessibleProject } from "@/lib/services/projects";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/deployments/export — project owner or ADMIN. CSV of the publish history. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const rows = await prisma.projectDeployment.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
    select: { createdAt: true, finishedAt: true, status: true, url: true, paymentsOn: true, message: true, startedBy: { select: { phone: true } } },
  });
  const csv = toCsv(
    ["Started", "Finished", "Result", "Address", "Online payment", "Note", "Started by"],
    rows.map((r) => [r.createdAt, r.finishedAt ?? "", r.status, r.url ?? "", r.paymentsOn ? "On (test)" : "Off", r.message ?? "", r.startedBy?.phone ?? ""]),
  );
  await audit({ actorId: user.id, action: "site.publish_export", entityType: "Project", entityId: project.id, metadata: { rows: rows.length } }, req);
  return csvResponse(`${project.slug}-publishes-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
