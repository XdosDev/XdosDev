import { useEffect, useState } from "react";
import type { CartQuote } from "@shared/api-types";
import { apiPost } from "./api";
import { useCart } from "./cart";

/** Server-priced view of the cart; refreshes whenever the cart changes. */
export function useCartQuote() {
  const { items } = useCart();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(items.length > 0);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(items.map((i) => [i.productId, i.quantity]));

  useEffect(() => {
    const lines: [string, number][] = JSON.parse(key);
    if (lines.length === 0) {
      setQuote(null);
      setError(null);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    apiPost<CartQuote>("/api/cart/quote", { items: lines.map(([productId, quantity]) => ({ productId, quantity })) }, ctrl.signal)
      .then((res) => {
        setQuote(res.data);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [key, attempt]);

  return { quote, error, loading, retry: () => setAttempt((a) => a + 1) };
}
