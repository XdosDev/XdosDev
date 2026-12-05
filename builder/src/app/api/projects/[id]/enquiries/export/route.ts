import { handler } from "@/lib/api";
import { audit } from "@/lib/audit";
import { csvResponse, toCsv } from "@/lib/csv";
import { exportEnquiries } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { enquiryExportQuery } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/enquiries/export — services owner or ADMIN. CSV of enquiries with contact details (audited). */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const { user, project } = await siteDataProject((await ctx.params).id, "SERVICES");
  const q = enquiryExportQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await exportEnquiries(project.id, q.status);
  const csv = toCsv(
    ["Reference", "Received", "Status", "Name", "Phone", "Email", "Service", "Preferred date", "Time of day", "Message", "Consent given"],
    rows.map((e) => [e.reference, e.createdAt, e.status, e.name, e.phone, e.email ?? "", e.serviceName ?? "", e.preferredDate ?? "", e.timeOfDay ?? "", e.message ?? "", e.consentAt]),
  );
  await audit({ actorId: user.id, action: "enquiry.export", entityType: "Project", entityId: project.id, metadata: { rows: rows.length, status: q.status ?? "all" } }, req);
  return csvResponse(`${project.slug}-enquiries-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
