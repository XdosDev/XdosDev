import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product } from "@shared/api-types";
import { MAX_CART_LINES, MAX_QUANTITY } from "@shared/checkout";

/**
 * The cart lives in the browser (localStorage) so it survives reloads on a phone.
 * It stores what to show quickly (name, photo, last-seen price); the server re-prices
 * every line before anything is shown as a total or charged.
 */
export type CartItem = { productId: string; slug: string; name: string; imageUrl: string | null; priceKobo: number; quantity: number };

type CartCtx = {
  items: CartItem[];
  count: number;
  add: (p: Product, quantity?: number) => { ok: boolean; message?: string };
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const STORAGE_KEY = "xdos-cart-v1";
const Ctx = createContext<CartCtx | null>(null);

function load(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (i): i is CartItem =>
          typeof i?.productId === "string" && typeof i?.name === "string" && Number.isInteger(i?.quantity) && i.quantity >= 1,
      )
      .slice(0, MAX_CART_LINES)
      .map((i) => ({ ...i, quantity: Math.min(i.quantity, MAX_QUANTITY) }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Private browsing or full storage: the cart still works for this visit.
    }
  }, [items]);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setItems(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback<CartCtx["add"]>(
    (p, quantity = 1) => {
      if (!p.inStock) return { ok: false, message: "This item is sold out." };
      const existing = items.find((i) => i.productId === p.id);
      if (!existing && items.length >= MAX_CART_LINES) return { ok: false, message: `Your cart can hold ${MAX_CART_LINES} different items.` };
      if (existing && existing.quantity >= MAX_QUANTITY) return { ok: false, message: `You can order up to ${MAX_QUANTITY} of one item.` };
      setItems((prev) => {
        const found = prev.find((i) => i.productId === p.id);
        if (found) {
          return prev.map((i) => (i.productId === p.id ? { ...i, quantity: Math.min(MAX_QUANTITY, i.quantity + quantity), priceKobo: p.priceKobo } : i));
        }
        return [...prev, { productId: p.id, slug: p.slug, name: p.name, imageUrl: p.imageUrl, priceKobo: p.priceKobo, quantity }];
      });
      return { ok: true };
    },
    [items],
  );

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) =>
      quantity < 1 ? prev.filter((i) => i.productId !== productId) : prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(MAX_QUANTITY, quantity) } : i)),
    );
  }, []);

  const remove = useCallback((productId: string) => setItems((prev) => prev.filter((i) => i.productId !== productId)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({ items, count: items.reduce((n, i) => n + i.quantity, 0), add, setQuantity, remove, clear }),
    [items, add, setQuantity, remove, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCart must be used inside CartProvider");
  return v;
}
