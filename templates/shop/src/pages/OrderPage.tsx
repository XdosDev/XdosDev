import { useEffect, useRef, useState } from "react";
import type { OrderSummary } from "@shared/api-types";
import { orderReferenceSchema } from "@shared/checkout";
import { siteConfig } from "@shared/site-config";
import { apiGet } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { Link } from "@/lib/router";
import { formatKobo, whatsappLink } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderTotals } from "@/components/OrderTotals";

/** How often, and how many times, to re-check a pending payment after Paystack sends the customer back. */
const POLL_MS = 3000;
const MAX_POLLS = 10;

const STATUS_TEXT: Record<OrderSummary["status"], { title: string; body: string }> = {
  paid: { title: "Thank you — payment received", body: "Your order is confirmed. We'll contact you about delivery." },
  pending: { title: "Waiting for payment confirmation", body: "This usually takes a few seconds. You can keep this page open." },
  failed: { title: "Payment didn't go through", body: "You haven't been charged for this order. You can try again from your cart." },
  needs_review: { title: "We're checking your payment", body: "The amount received doesn't match this order. The shop will contact you." },
};

export function OrderPage({ reference }: { reference: string }) {
  const valid = orderReferenceSchema.safeParse(reference).success;
  const { clear } = useCart();
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(valid);
  const [polls, setPolls] = useState(0);
  const cleared = useRef(false);

  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    apiGet<OrderSummary>(`/api/orders/${encodeURIComponent(reference)}`, ctrl.signal)
      .then((r) => {
        setOrder(r.data);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [reference, valid, polls]);

  // Keep checking a pending payment for a short while.
  useEffect(() => {
    if (order?.status !== "pending" || polls >= MAX_POLLS) return;
    const t = window.setTimeout(() => setPolls((n) => n + 1), POLL_MS);
    return () => window.clearTimeout(t);
  }, [order, polls]);

  // The cart has become this order once it's paid.
  useEffect(() => {
    if (order?.status === "paid" && !cleared.current) {
      cleared.current = true;
      clear();
    }
  }, [order, clear]);

  if (!valid || (!loading && !order && !error)) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <h1 className="text-xl font-semibold">Order not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">Check the link, or contact the shop.</p>
        <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
          Back to the shop
        </Link>
      </div>
    );
  }

  if (loading && !order) {
    return (
      <div className="mx-auto max-w-lg space-y-3" aria-busy="true" aria-label="Loading your order">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!order) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-lg border p-6 text-center">
        <p className="font-medium">We couldn't load this order.</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" className="mt-4" onClick={() => { setLoading(true); setPolls((n) => n + 1); }}>
          Try again
        </Button>
      </div>
    );
  }

  const text = STATUS_TEXT[order.status];
  const stillPending = order.status === "pending" && polls >= MAX_POLLS;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="rounded-lg border p-5" role="status">
        <h1 className="text-xl font-semibold">{text.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {stillPending ? "We haven't heard from Paystack yet. If you completed the payment, it will show here shortly." : text.body}
        </p>
        <p className="mt-3 text-xs text-muted-foreground">Order reference: {order.reference}</p>
        {stillPending && (
          <Button variant="outline" className="mt-3" onClick={() => setPolls(0)}>
            Check again
          </Button>
        )}
      </div>
      <div className="space-y-3 rounded-lg border p-5">
        <ul className="space-y-1 text-sm">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-2">
              <span>
                {i.quantity} × {i.productName}
              </span>
              <span>{formatKobo(i.lineTotalKobo)}</span>
            </li>
          ))}
        </ul>
        <OrderTotals subtotalKobo={order.subtotalKobo} deliveryKobo={order.deliveryKobo} totalKobo={order.totalKobo} />
      </div>
      <div className="flex flex-wrap gap-2">
        {order.status === "failed" && (
          <Link href="/cart" className="inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
            Back to cart
          </Link>
        )}
        {siteConfig.whatsappNumber && (
          <a
            href={whatsappLink(siteConfig.whatsappNumber, `Hello ${siteConfig.businessName}, I'm asking about my order ${order.reference}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium"
          >
            Ask about this order on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
