"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/empty-state";
import { PaginationBar } from "@/components/app/pagination-bar";
import { useApiQuery } from "@/lib/client/use-api-query";
import { formatDateTime, formatKobo } from "@/lib/client/format";
import type { OrderDetailDTO, OrderRowDTO, OrderStatusValue, SiteListMeta } from "@/lib/client/types";
import { useProject } from "./project-shell";

export const ORDER_STATUS: Record<OrderStatusValue, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  pending: { label: "Waiting for payment", variant: "secondary" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Payment failed", variant: "destructive" },
  needs_review: { label: "Check payment", variant: "warning" },
};

/** Orders tab (shops): orders customers placed on the published site. */
export function ProjectOrders() {
  const { project } = useProject();
  const base = `/api/projects/${project.id}/orders`;
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | OrderStatusValue>("");
  const [open, setOpen] = useState<string | null>(null);
  const filter = status ? `&status=${status}` : "";
  const { data, meta, loading, error, reload } = useApiQuery<OrderRowDTO[], SiteListMeta>(`${base}?page=${page}&pageSize=20${filter}`);

  return (
    <div className="max-w-5xl space-y-6">
      {open && <OrderDetail base={base} reference={open} onClose={() => setOpen(null)} />}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle>Orders</CardTitle>
            <CardDescription>Orders placed on your published site, newest first. Paid orders are confirmed by Paystack.</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="order-status">Show</Label>
              <NativeSelect
                id="order-status"
                className="w-48"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as "" | OrderStatusValue);
                  setPage(1);
                }}
              >
                <option value="">All orders</option>
                {(Object.keys(ORDER_STATUS) as OrderStatusValue[]).map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS[s].label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button variant="outline" asChild disabled={!meta?.total}>
              <a href={`${base}/export${status ? `?status=${status}` : ""}`} download>
                <Download /> Export CSV
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <Alert variant="destructive" className="mx-6 mb-4">
              <AlertDescription>
                {error}{" "}
                <button className="underline" onClick={reload}>
                  Try again
                </button>
              </AlertDescription>
            </Alert>
          )}
          {loading && !data ? (
            <div className="space-y-2 px-6 pb-6" aria-busy="true" aria-label="Loading orders">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : data && data.length > 0 ? (
            <>
              <Table className={loading ? "opacity-60" : ""}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Placed</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((o) => (
                    <TableRow key={o.reference}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                      <TableCell>{o.customerName}</TableCell>
                      <TableCell>
                        <Badge variant={ORDER_STATUS[o.status]?.variant ?? "secondary"}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{o.itemCount}</TableCell>
                      <TableCell className="text-right">{formatKobo(o.totalKobo)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => setOpen(o.reference)} aria-label={`View order ${o.reference}`}>
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
            </>
          ) : (
            !error &&
            (meta && !meta.published ? (
              <EmptyState
                title="Your shop isn't published yet"
                description="Orders appear here once customers can buy from your live site."
                action={
                  <Button asChild>
                    <Link href={`/projects/${project.id}/publish`}>Publish your site</Link>
                  </Button>
                }
              />
            ) : status ? (
              <EmptyState
                title="No orders with this status"
                description="Try another filter to see the rest of your orders."
                action={
                  <Button variant="outline" onClick={() => setStatus("")}>
                    Show all orders
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No orders yet"
                description="When a customer orders from your live site, it shows here. Share your site's address to get your first order."
                action={
                  <Button asChild>
                    <Link href={`/projects/${project.id}/publish`}>See your site&apos;s address</Link>
                  </Button>
                }
              />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function OrderDetail({ base, reference, onClose }: { base: string; reference: string; onClose: () => void }) {
  const { data: o, loading, error, reload } = useApiQuery<OrderDetailDTO>(`${base}/${reference}`);
  return (
    <Card className="border-primary/40">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Order {reference}</CardTitle>
          {o && <CardDescription>Placed {formatDateTime(o.createdAt)}</CardDescription>}
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close order">
          <X />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              {error}{" "}
              <button className="underline" onClick={reload}>
                Try again
              </button>
            </AlertDescription>
          </Alert>
        )}
        {loading && !o ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading order">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : o ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={ORDER_STATUS[o.status]?.variant ?? "secondary"}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge>
              {o.paidAt && <span className="text-muted-foreground">Paid {formatDateTime(o.paidAt)}</span>}
            </div>
            {o.status === "needs_review" && (
              <Alert>
                <AlertDescription>
                  Paystack&apos;s amount didn&apos;t match this order{o.paidKobo !== null ? ` (charged ${formatKobo(o.paidKobo)}, order total ${formatKobo(o.totalKobo)})` : ""}. Check the
                  payment in your Paystack dashboard{o.paystackTransactionId ? ` (transaction ${o.paystackTransactionId})` : ""} before sending the order.
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="font-medium">Customer</p>
                <p>{o.customerName}</p>
                <p>
                  <a className="underline" href={`tel:${o.customerPhone}`}>
                    {o.customerPhone}
                  </a>
                </p>
                <p>
                  <a className="underline" href={`mailto:${o.customerEmail}`}>
                    {o.customerEmail}
                  </a>
                </p>
              </div>
              <div>
                <p className="font-medium">Deliver to</p>
                <p className="whitespace-pre-line">{o.deliveryAddress}</p>
                {o.note && <p className="mt-1 text-muted-foreground">Note: {o.note}</p>}
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {o.items.map((i, n) => (
                  <TableRow key={n}>
                    <TableCell>{i.productName}</TableCell>
                    <TableCell className="text-right">{formatKobo(i.unitPriceKobo)}</TableCell>
                    <TableCell className="text-right">{i.quantity}</TableCell>
                    <TableCell className="text-right">{formatKobo(i.lineTotalKobo)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell colSpan={3} className="text-right text-muted-foreground">
                    Delivery
                  </TableCell>
                  <TableCell className="text-right">{formatKobo(o.deliveryKobo)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={3} className="text-right font-medium">
                    Total
                  </TableCell>
                  <TableCell className="text-right font-medium">{formatKobo(o.totalKobo)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
