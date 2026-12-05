import { handler, ok } from "@/lib/api";
import { pageMeta } from "@/lib/pagination";
import { listOrders } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { orderListQuery } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/orders — shop owner or ADMIN. Orders on the published site, newest first, paginated. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const { project } = await siteDataProject((await ctx.params).id, "SHOP");
  const q = orderListQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const r = await listOrders(project.id, q);
  return ok(r.rows, { meta: { ...pageMeta(q, r.total), published: r.published } });
});
