import type { Product } from "@shared/api-types";
import { formatKobo } from "@/lib/utils";

export function ProductCard({ product }: { product: Product }) {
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
      </div>
    </article>
  );
}
