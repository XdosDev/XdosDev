import { assertSameOrigin, handler, ok, parseJson } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getEnquiry, setEnquiryStatus } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { enquiryReferenceSchema, updateEnquirySchema } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string; reference: string }> };

/** GET /api/projects/:id/enquiries/:reference — services owner or ADMIN. One enquiry with contact details (audited). */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const params = await ctx.params;
  const { user, project } = await siteDataProject(params.id, "SERVICES");
  const reference = enquiryReferenceSchema.parse(params.reference);
  const enquiry = await getEnquiry(project.id, reference);
  await audit({ actorId: user.id, action: "enquiry.view", entityType: "Project", entityId: project.id, metadata: { reference } }, req);
  return ok(enquiry);
});

/** PATCH /api/projects/:id/enquiries/:reference — services owner or ADMIN. { status: new | contacted | closed } (audited). */
export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const params = await ctx.params;
  const { user, project } = await siteDataProject(params.id, "SERVICES");
  const reference = enquiryReferenceSchema.parse(params.reference);
  const input = await parseJson(req, updateEnquirySchema);
  const change = await setEnquiryStatus(project.id, reference, input.status);
  await audit({ actorId: user.id, action: "enquiry.status_update", entityType: "Project", entityId: project.id, metadata: { reference, ...change } }, req);
  return ok({ reference, status: change.after });
});
