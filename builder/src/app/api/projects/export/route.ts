import { prisma } from "@/lib/db";
import { handler } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";
import { maskPhone } from "@/lib/phone";
import { projectListQuerySchema } from "@/lib/validation/project";
import { projectSelect, projectWhere } from "@/lib/services/projects";
import { env } from "@/lib/env";

/** GET /api/projects/export — CSV of the same list the user can see (max 10,000 rows). */
export const GET = handler(async (req: Request) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const query = projectListQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await prisma.project.findMany({
    where: projectWhere(user, query),
    select: projectSelect,
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
  });
  const domain = env().APP_SITES_DOMAIN;
  const csv = toCsv(
    ["Name", "Web address", "Template", "Status", "Owner", "Created", "Updated"],
    rows.map((p) => [p.name, `${p.slug}.${domain}`, p.template, p.status, maskPhone(p.owner.phone), p.createdAt, p.updatedAt]),
  );
  await audit({ actorId: user.id, action: "project.export", entityType: "Project", metadata: { rows: rows.length, scope: query.scope } }, req);
  return csvResponse(`xdosdev-projects-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
