import { handler } from "@/lib/api";
import { audit } from "@/lib/audit";
import { csvResponse, toCsv } from "@/lib/csv";
import { exportOrders } from "@/lib/services/site-data";
import { siteDataProject } from "@/lib/services/site-data-access";
import { orderExportQuery } from "@/lib/validation/site-data";

type Ctx = { params: Promise<{ id: string }> };

const naira = (kobo: number | null) => (kobo === null ? "" : (kobo / 100).toFixed(2));

/** GET /api/projects/:id/orders/export — shop owner or ADMIN. CSV of orders with customer details (audited). */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const { user, project } = await siteDataProject((await ctx.params).id, "SHOP");
  const q = orderExportQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await exportOrders(project.id, q.status);
  const csv = toCsv(
    ["Reference", "Placed", "Status", "Customer", "Phone", "Email", "Delivery address", "Note", "Items", "Total (NGN)", "Paid (NGN)", "Paid at"],
    rows.map((o) => [o.reference, o.createdAt, o.status, o.customerName, o.customerPhone, o.customerEmail, o.deliveryAddress, o.note ?? "", o.itemCount, naira(o.totalKobo), naira(o.paidKobo), o.paidAt ?? ""]),
  );
  await audit({ actorId: user.id, action: "order.export", entityType: "Project", entityId: project.id, metadata: { rows: rows.length, status: q.status ?? "all" } }, req);
  return csvResponse(`${project.slug}-orders-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
