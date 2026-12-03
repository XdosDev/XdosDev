import { formatKobo } from "@/lib/utils";

export function OrderTotals({ subtotalKobo, deliveryKobo, totalKobo }: { subtotalKobo: number; deliveryKobo: number; totalKobo: number }) {
  return (
    <dl className="space-y-1 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd>{formatKobo(subtotalKobo)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Delivery</dt>
        <dd>{deliveryKobo > 0 ? formatKobo(deliveryKobo) : "Free"}</dd>
      </div>
      <div className="flex justify-between border-t pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd>{formatKobo(totalKobo)}</dd>
      </div>
    </dl>
  );
}
