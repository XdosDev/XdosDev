import { handler, ok } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getOrder } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { orderReferenceSchema } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string; reference: string }> };

/** GET /api/projects/:id/orders/:reference — shop owner or ADMIN. One order with the customer's details (audited). */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const params = await ctx.params;
  const { user, project } = await siteDataProject(params.id, "SHOP");
  const reference = orderReferenceSchema.parse(params.reference);
  const order = await getOrder(project.id, reference);
  await audit({ actorId: user.id, action: "order.view", entityType: "Project", entityId: project.id, metadata: { reference } }, req);
  return ok(order);
});
