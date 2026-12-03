import { useCart } from "@/lib/cart";
import { useCartQuote } from "@/lib/use-cart-quote";
import { whatsappOrderLink } from "@/lib/whatsapp-order";
import { Link } from "@/lib/router";
import { formatKobo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderTotals } from "@/components/OrderTotals";
import { MAX_QUANTITY } from "@shared/checkout";

export function CartPage() {
  const { items, setQuantity, remove } = useCart();
  const { quote, error, loading, retry } = useCartQuote();

  if (items.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <h1 className="text-xl font-semibold">Your cart is empty</h1>
        <p className="mt-1 text-sm text-muted-foreground">Add something you like and it will show up here.</p>
        <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
          Browse products
        </Link>
      </div>
    );
  }

  if (!quote && loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading your cart">
        <Skeleton className="h-8 w-40" />
        {items.map((i) => (
          <Skeleton key={i.productId} className="h-20" />
        ))}
      </div>
    );
  }

  if (!quote) {
    return (
      <div role="alert" className="rounded-lg border p-6 text-center">
        <p className="font-medium">We couldn't load your cart.</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" className="mt-4" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  const unavailable = quote.unavailable.map((u) => ({ ...u, name: items.find((i) => i.productId === u.productId)?.name ?? "An item" }));
  const waLink = whatsappOrderLink(quote);

  return (
    <div className={loading ? "opacity-60 transition-opacity" : undefined}>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight">Your cart</h1>

      {error && (
        <p role="alert" className="mb-4 rounded-lg border p-3 text-sm">
          {error}{" "}
          <button className="underline" onClick={retry}>
            Try again
          </button>
        </p>
      )}

      {unavailable.length > 0 && (
        <div role="alert" className="mb-4 space-y-2 rounded-lg border p-4 text-sm">
          <p className="font-medium">Some items can't be ordered right now:</p>
          {unavailable.map((u) => (
            <div key={u.productId} className="flex items-center justify-between gap-3">
              <span>
                {u.name} — {u.reason === "sold_out" ? "sold out" : "no longer sold"}
              </span>
              <Button variant="outline" onClick={() => remove(u.productId)}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <ul className="divide-y rounded-lg border">
          {quote.lines.map((l) => (
            <li key={l.productId} className="flex gap-3 p-3">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                {l.imageUrl && <img src={l.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{l.name}</span>
                  <span className="shrink-0 font-semibold">{formatKobo(l.lineTotalKobo)}</span>
                </div>
                <span className="text-sm text-muted-foreground">{formatKobo(l.unitPriceKobo)} each</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" className="w-10 px-0" aria-label={`One less ${l.name}`} onClick={() => setQuantity(l.productId, l.quantity - 1)}>
                    −
                  </Button>
                  <span className="w-8 text-center" aria-label="Quantity">
                    {l.quantity}
                  </span>
                  <Button
                    variant="outline"
                    className="w-10 px-0"
                    aria-label={`One more ${l.name}`}
                    disabled={l.quantity >= MAX_QUANTITY}
                    onClick={() => setQuantity(l.productId, l.quantity + 1)}
                  >
                    +
                  </Button>
                  <button className="ml-auto text-sm text-muted-foreground underline" onClick={() => remove(l.productId)}>
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
          {quote.lines.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">None of these items can be ordered right now.</li>}
        </ul>

        <aside className="h-fit space-y-4 rounded-lg border p-4">
          <OrderTotals subtotalKobo={quote.subtotalKobo} deliveryKobo={quote.deliveryKobo} totalKobo={quote.totalKobo} />
          {quote.lines.length > 0 && unavailable.length === 0 ? (
            <Link href="/checkout" className="flex h-11 w-full items-center justify-center rounded-lg bg-brand text-sm font-medium text-brand-foreground">
              Checkout and pay
            </Link>
          ) : (
            <Button className="h-11 w-full" disabled>
              Checkout and pay
            </Button>
          )}
          {waLink && quote.lines.length > 0 && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center rounded-lg border text-sm font-medium"
            >
              Order on WhatsApp instead
            </a>
          )}
        </aside>
      </div>
    </div>
  );
}
