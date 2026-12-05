import { handler, ok } from "@/lib/api";
import { pageMeta } from "@/lib/pagination";
import { listEnquiries } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { enquiryListQuery } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/enquiries — services owner or ADMIN. Enquiries on the published site, newest first, paginated. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const { project } = await siteDataProject((await ctx.params).id, "SERVICES");
  const q = enquiryListQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const r = await listEnquiries(project.id, q);
  return ok(r.rows, { meta: { ...pageMeta(q, r.total), published: r.published } });
});
