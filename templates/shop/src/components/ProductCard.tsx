import { useState } from "react";
import type { Product } from "@shared/api-types";
import { formatKobo } from "@/lib/utils";
import { useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const [notice, setNotice] = useState<string | null>(null);

  function addToCart() {
    const res = add(product);
    setNotice(res.ok ? "Added to cart" : (res.message ?? "Couldn't add this item."));
    window.setTimeout(() => setNotice(null), 2500);
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border">
      <div className="aspect-square bg-muted">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No photo yet</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="font-medium leading-snug">{product.name}</h3>
        {product.description && <p className="line-clamp-2 text-sm text-muted-foreground">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold">{formatKobo(product.priceKobo)}</span>
          {!product.inStock && <span className="text-xs text-muted-foreground">Sold out</span>}
        </div>
        <Button className="mt-2 w-full" disabled={!product.inStock} onClick={addToCart} aria-label={`Add ${product.name} to cart`}>
          {product.inStock ? "Add to cart" : "Sold out"}
        </Button>
        <p role="status" aria-live="polite" className="min-h-5 text-center text-xs text-muted-foreground">
          {notice}
        </p>
      </div>
    </article>
  );
}
