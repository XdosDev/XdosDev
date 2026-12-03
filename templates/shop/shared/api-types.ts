/** Shapes shared by the Worker API and the React front end. Prices are integers in kobo. */
export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceKobo: number;
  imageUrl: string | null;
  inStock: boolean;
};

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type ApiSuccess<T, M = undefined> = { success: true; data: T; meta?: M };
export type ApiFailure = { success: false; error: { code: string; message: string; details?: unknown } };

/** One cart line priced by the server from the current catalogue. */
export type QuoteLine = {
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  unitPriceKobo: number;
  quantity: number;
  lineTotalKobo: number;
};

export type CartQuote = {
  lines: QuoteLine[];
  /** Products in the cart that no longer exist or are sold out; they are not in `lines`. */
  unavailable: { productId: string; reason: "not_found" | "sold_out" }[];
  subtotalKobo: number;
  deliveryKobo: number;
  totalKobo: number;
};

export type CheckoutResult = { reference: string; authorizationUrl: string };

export type OrderStatus = "pending" | "paid" | "failed" | "needs_review";

/** What the public order page may show: no customer contact details. */
export type OrderSummary = {
  reference: string;
  status: OrderStatus;
  items: { productName: string; unitPriceKobo: number; quantity: number; lineTotalKobo: number }[];
  subtotalKobo: number;
  deliveryKobo: number;
  totalKobo: number;
  createdAt: string;
  paidAt: string | null;
};
