import { useCallback, useEffect, useState } from "react";
import type { PageMeta, Product } from "@shared/api-types";
import { apiGet } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "./ProductCard";

const PAGE_SIZE = 24;

export function Catalogue() {
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    const ctrl = new AbortController();
    apiGet<Product[], PageMeta>(`/api/products?page=${page}&pageSize=${PAGE_SIZE}`, ctrl.signal)
      .then((res) => {
        setProducts(res.data);
        setMeta(res.meta ?? null);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [page, attempt]);

  function go(p: number) {
    setLoading(true);
    setPage(p);
  }

  if (loading && !products) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading products">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[3/4]" />
        ))}
      </div>
    );
  }

  if (error && !products) {
    return (
      <div role="alert" className="rounded-lg border p-6 text-center">
        <p className="font-medium">We couldn't load the products.</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => {
            setLoading(true);
            retry();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (!products || products.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <p className="font-medium">No products yet</p>
        <p className="mt-1 text-sm text-muted-foreground">New items will appear here soon. Check back shortly.</p>
      </div>
    );
  }

  return (
    <div className={loading ? "opacity-60 transition-opacity" : undefined}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {meta && meta.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Product pages">
          <Button variant="outline" disabled={loading || page <= 1} onClick={() => go(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {meta.page} of {meta.totalPages}
          </span>
          <Button variant="outline" disabled={loading || page >= meta.totalPages} onClick={() => go(page + 1)}>
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
