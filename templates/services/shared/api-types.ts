/** Shapes shared by the Worker API and the React front end. Prices are integers in kobo. */
export type Service = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** "From ₦…" price; null means "ask for a price". */
  priceFromKobo: number | null;
  durationMinutes: number | null;
  imageUrl: string | null;
};

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type ApiSuccess<T, M = undefined> = { success: true; data: T; meta?: M };
export type ApiFailure = { success: false; error: { code: string; message: string; details?: unknown } };

export type EnquiryResult = { reference: string };
